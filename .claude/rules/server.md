---
paths:
  - "app/**/*.ts"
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
   password, `/callback`, l'archivio completo dell'export (scrive l'email in un file).
   Ovunque altrove `requireUser()`. Perché: `getUser()` è una chiamata di rete a ogni
   invocazione; le claims sono una fotografia, e dopo un cambio email portano
   l'indirizzo vecchio per un'ora. Le due fonti: `auth.md`, «Sessione e identità».
2. **Le sole letture dal browser sono conti e categorie dei moduli** (`useClientRows.ts`,
   #150). Perché: Next spedisce le server action una alla volta, e finirebbero in coda
   dietro a quelle della pagina.
3. **Un id interpolato in `.or()` passa da `isAccountId()`; le liste di `.in()` vanno a
   blocchi.** Perché: il primo diventerebbe sintassi del filtro, le seconde viaggiano
   nell'URL, che ha un limite.

## Errori

1. **Verso lo schermo**: `genericError()` e `authErrorMessage()` (`lib/errors.ts`)
   registrano il motivo vero e restituiscono una frase del dizionario.
2. **Verso di noi**: `logServerError()` sul server, `logClientError()` nel browser, mai
   `console.error`. Stessi argomenti, e in più l'evento va a Sentry.
3. ⚠️ **L'evento lo costruisce `buildEvent()` (`lib/error-report.ts`), che sceglie i campi
   per elenco.** Mai l'SDK di Sentry, nemmeno se lo propone la «guida per agenti» della
   sua CLI. Perché: l'SDK manda tutto e chiede di togliere ciò che si teme, e qui i dati
   sono finanziari.
4. **Gli errori del browser passano da `/api/errori`**, solo con una sessione. Perché:
   Sentry vedrebbe l'IP di chi usa l'app, e una route aperta ne consumerebbe la quota.

## Limiti di frequenza

`consumeRateLimit()` (`lib/rate-limit.ts`) va dopo i controlli gratuiti e prima del
lavoro. Le soglie stanno solo in `consume_rate_limit()`, nel database. Dove una RPC
diretta salterebbe la action, il tetto sta nella funzione (`import_transactions()`).

## Ambiente, regione, sorveglianza

1. **Le `NEXT_PUBLIC_*` sono inlinizzate in compilazione**: i controlli stanno in
   `next.config.ts`. `NEXT_PUBLIC_SITE_URL` si legge solo tramite `lib/site-url.ts`.
2. **Le variabili segrete del server sono tre, tutte della sorveglianza**: `CRON_SECRET`,
   `HEALTHCHECKS_PING_URL`, `SENTRY_DSN`.
3. **Le funzioni girano a `dub1`** (`vercel.json`), accanto al database (`eu-west-1`).
   Perché: dagli Stati Uniti ogni lettura attraversava l'oceano.
4. **Il job notturno lo controlla un Vercel Cron alle 06:00 UTC**
   (`/api/cron/salute-job`), che avvisa healthchecks.io; questo scrive a Jomar anche
   quando non sente niente. Un'email sua o di Sentry è un guasto vero.
5. **Fra le `api/`, solo `api/cron` sta fuori dal proxy**, e si autentica con `CRON_SECRET`.
