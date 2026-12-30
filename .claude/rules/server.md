---
paths:
  - "app/**/*.ts"
  - "app/**/page.tsx"
  - "app/**/layout.tsx"
  - "lib/auth.ts"
  - "lib/account.ts"
  - "lib/accounts.ts"
  - "lib/errors.ts"
  - "lib/error-*.ts"
  - "lib/client-errors.ts"
  - "lib/rate-limit.ts"
  - "lib/site-url.ts"
  - "lib/job-health.ts"
  - "lib/supabase/**"
  - "components/UI/useClientRows.ts"
  - "instrumentation*.ts"
  - "next.config.ts"
  - "proxy.ts"
  - "vercel.json"
---

# Server: action, errori, limiti, sorveglianza

Storia: `docs/storia/costo-richieste-supabase`, `issue-124-errori`,
`issue-160-osservabilita`, `issue-161-limiti`, `issue-150-form-tre-stati`.

Il dettaglio delle regole «Dati, sicurezza, server» di `CLAUDE.md`: là la regola, qui
dove vale e con che cosa si applica.

## Leggere l'utente e i dati

1. **Il dato vivo** (`auth.getUser()`, `requireLiveUser()`, `getAccountContext()`) serve
   solo in: cambio email e password, eliminazione, impostazioni dell'account, recupero
   password, `/callback`, l'uscita dagli altri dispositivi (`auth.md`), l'archivio completo
   dell'export (scrive l'email in un file).
   Ovunque altrove `requireUser()`. Perché: `getUser()` è una chiamata di rete a ogni
   invocazione; le claims sono una fotografia, e dopo un cambio email portano
   l'indirizzo vecchio per un'ora. Le due fonti: `auth.md`, «Sessione e identità».
2. **Le letture dal browser ammesse dalla regola 3 passano da `useClientRows.ts`.** Perché
   esistono: Next spedisce le server action una alla volta, e finirebbero in coda dietro a
   quelle della pagina (#150).
3. **`isAccountId()` serve su ogni id interpolato in `.or()`; le liste di `.in()` vanno a
   blocchi.** Perché: viaggiano nell'URL, che ha un limite.

## Creare una riga

1. **L'id lo sceglie il client** (`useNewRow()`, o `newUuid()` fuori da un pannello), una volta per
   apertura, mai dentro il gestore del salvataggio. Perché: se si perde la risposta e non la richiesta, Next la ripete da sé
   o riprova chi la usa, e senza id le righe diventano due (#366, `issue-366-risposta-persa`).
2. **La seconda volta trova la riga, e la corregge solo chi ha toccato di nuovo «Salva»** (`again`):
   con un `upsert`, o su `23505` con l'action di modifica, se ha controlli suoi. Perché: la ripetizione
   di Next può arrivare ore dopo, e annullerebbe una correzione fatta altrove.
   - ⚠️ Mai un `upsert` se la prima volta ha già avuto conseguenze: su una ricorrenza riporta indietro
     `next_run`, e il movimento si genera due volte.
3. **Togliere molte righe insieme vuole gli id di quelle a schermo**, mai «tutte». Perché: la ripetizione
   di Next, ore dopo, porterebbe via ciò che è stato rifatto altrove (#373, `issue-146-pianifica`).

## Errori

1. **Le funzioni della regola 6 fanno due cose**: `genericError()` e `authErrorMessage()`
   (`lib/errors.ts`) registrano il motivo vero e restituiscono una frase del dizionario.
2. **`logServerError()` e `logClientError()` prendono gli argomenti di `console.error`**, e
   in più mandano l'evento a Sentry (progetto nella regione UE).
3. ⚠️ **L'evento lo costruisce `buildEvent()` (`lib/error-report.ts`), che sceglie i campi
   per elenco.** Mai l'SDK di Sentry, nemmeno se lo propone la «guida per agenti» della
   sua CLI. Perché: l'SDK manda tutto e chiede di togliere ciò che si teme, e qui i dati
   sono finanziari.
4. **Gli errori del browser passano da `/api/errori`**, solo con una sessione. Perché:
   Sentry vedrebbe l'IP di chi usa l'app, e una route aperta ne consumerebbe la quota.

## Limiti di frequenza

La regola 11, con `lib/rate-limit.ts`. Le soglie stanno solo in `consume_rate_limit()`, nel
database. Dove una RPC diretta salterebbe la action, il tetto sta nella funzione
(`import_transactions()`).

Una `fetch` con `next.revalidate` non è un tetto alle chiamate verso un servizio. Perché: porta
il tag `_N_T_/layout`, e ogni salvataggio la svuota con `revalidatePath("/", "layout")` (#308).

## Ambiente, regione, sorveglianza

1. **Le `NEXT_PUBLIC_*` sono inlinizzate in compilazione**: i controlli stanno in
   `next.config.ts`. `NEXT_PUBLIC_SITE_URL` si legge solo tramite `lib/site-url.ts`.
2. **Le variabili segrete del server sono cinque**: `CRON_SECRET`, `HEALTHCHECKS_PING_URL`,
   `SENTRY_DSN` per la sorveglianza, `VAPID_PRIVATE_KEY` e `PUSH_SECRET` per gli avvisi sul
   telefono.
3. **Le funzioni girano a `dub1`** (`vercel.json`), accanto al database (`eu-west-1`).
   Perché: dagli Stati Uniti ogni lettura attraversava l'oceano.
4. **Il job notturno lo controlla un Vercel Cron alle 06:00 UTC**
   (`/api/cron/salute-job`), che avvisa healthchecks.io; questo scrive a Jomar anche
   quando non sente niente. Un'email sua o di Sentry è un guasto vero.
5. **Fra le `api/`, solo `api/cron` sta fuori dal proxy**, e ogni route si autentica col suo segreto
   (`hasBearer()`, `lib/bearer.ts`).
