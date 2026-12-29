---
paths:
  - "app/**/welcome/**"
  - "app/**/sign/**"
  - "app/**/signout/**"
  - "app/**/callback/**"
  - "app/**/recupera-password/**"
  - "app/**/reimposta-password/**"
  - "app/**/email-confermata/**"
  - "app/auth/**"
  - "app/**/start/**"
  - "app/**/preference/**"
  - "app/**/category/**"
  - "app/**/impostazioni/account/**"
  - "app/**/impostazioni/email/**"
  - "app/**/impostazioni/password/**"
  - "app/**/impostazioni/elimina/**"
  - "lib/supabase/**"
  - "lib/auth.ts"
  - "lib/account.ts"
  - "lib/recovery.ts"
  - "lib/portachiavi*.ts"
  - "lib/active-user*.ts"
  - "lib/after-sign-in.ts"
  - "app/(main)/cambio-account-actions.ts"
  - "lib/safe-redirect.ts"
  - "lib/errors.ts"
  - "components/LoginForm.tsx"
  - "components/SignUpForm.tsx"
  - "components/features/useSignOut.ts"
  - "components/features/StaleTabGuard.tsx"
  - "components/features/PasswordChangeForm.tsx"
  - "components/features/EmailChangeForm.tsx"
  - "components/features/DeleteAccountFlow.tsx"
  - "proxy.ts"
---

# Accesso, sessione, onboarding

Storia: `docs/storia/auth-flusso` (il flusso completo e il collaudo della #116),
`issue-341-esci` (l'uscita che dice quando non riesce),
`costo-richieste-supabase` (claims e header di cache),
`issue-043-ricostruzione-schema` (`currency`), `issue-124-errori`,
`issue-294-onboarding-a-meta`, `issue-292-portachiavi`, `issue-292-scheda-indietro`.

## Il flusso

1. **Il percorso**: `/welcome`, poi `/sign` (login, o registrazione con
   `?tab=signup`), poi `/callback` per OAuth e conferme, poi l'onboarding
   `/start` → `/preference` → `/category`, infine `/`.
2. **Il cancello dell'onboarding è `profiles.currency`** (NULL = da fare). Un
   cancello presuppone ciò che sta dietro: il primo conto nasce in
   `savePreferences()`, PRIMA dell'upsert che apre il cancello.
3. ⚠️ **`saveCategories()` aggiunge e non cancella mai.**
   `transactions.category_id` è in cascata, e la versione che cancellava e
   reinseriva ha portato via tutti i movimenti di un utente (#116). Il layout di
   `(onboarding)` che rimanda in home è una comodità, non la protezione.
4. **Login, `/callback` e cambio account passano da `afterSignIn()`**, che legge il
   profilo con `maybeSingle()` e guarda l'errore: «la riga non c'è» porta a `/start`,
   «non l'ho letta» porta in home.
5. **`signup()` regge entrambe le configurazioni di *Confirm email***: senza
   sessione mostra «controlla l'email», con la sessione va a `/start`.
   `emailRedirectTo` punta a `/callback`.
6. **Chi non ha una valuta torna a `/start` da ogni pagina**: lo fa il proxy,
   con `needsOnboarding()` e `gateAppliesTo()` (`lib/onboarding.ts`), le stesse
   funzioni del login. Mai una POST, mai su una lettura fallita, mai
   `/impostazioni/elimina`. Perché: il rimando stava solo nel login, e chi
   usciva a metà non tornava più (#294).
   - `/start` tiene il suo «Esci» e il link all'eliminazione (#313): è l'unica
     pagina che resta.
   - Chi apre la sessione di un account senza leggerne il profilo toglie il
     cookie della valuta (`clearCurrencyCookie()`): col cookie di un altro il
     proxy non si accorge di niente.
7. **Chi non ha categorie riceve un invito, non un cancello**, e «nessuna» vuol
   dire né di spesa né di entrata (`ONBOARDING_CATEGORY_TYPES`), nell'invito e
   nel layout. Perché: chi le cancella resterebbe chiuso nell'onboarding; e un
   obiettivo, che è una categoria, spegneva l'invito a chi non aveva scelto.

## Sessione e identità

1. **Due fonti, due tipi.**
   - `getProfileHeader()` legge le claims: è una fotografia, non espone né email
     né provider, e serve solo a disegnare.
   - `getSidebarProfile()` ci aggiunge l'email delle claims, per la barra
     laterale: può essere vecchia di un'ora, quindi mai per decidere (#295).
   - `getAccountContext()` e `requireLiveUser()` (`lib/auth.ts`) interrogano
     GoTrue: sono vivi, e servono a decidere.
   - `hasPasswordIdentity`, per la UI e per il server, viene dalla stessa fonte
     viva.
2. **`requireUser()` (claims) e `requireLiveUser()` (vivo) non sono
   intercambiabili**: i nomi sono diversi apposta.
3. **Il risparmio delle claims regge solo con le chiavi ES256** (JWKS): con
   HS256 `getClaims()` ripiega in silenzio su `getUser()`. La card Auth del
   pannello Supabase deve restare piatta.
4. **`createClient()` sta in `cache()`**: un client per render, quindi un solo
   rinnovo del refresh token, che è monouso.
5. **Le risposte che scrivono cookie di sessione non sono memorizzabili.** Il
   proxy applica gli header di `setAll` anche ai redirect; le rotte fuori dal
   proxy (`/callback`, `/auth/confirm`, i signout) hanno la regola in
   `next.config.ts`.
6. **Il proxy**:
   - su un errore di rete lascia passare: un redirect a `/welcome` dichiarerebbe
     il falso;
   - una rotta pubblica nuova va in `PUBLIC_PATHS`;
   - le richieste che il browser fa da sé (manifest, icone, service worker) si
     escludono dal matcher, ancorate al confine di segmento.
7. ⚠️ **Si esce solo con `useSignOut()`, che chiama la route `/auth/signout`: mai
   una server action.** Se la route non risponde la sessione resta, e lo si
   dice. Perché: a sessione già finita il proxy rimanda a `/welcome` la POST di
   un'action, Next lo legge come un errore, e l'app diceva che l'uscita non era
   riuscita a chi era già fuori; senza rete l'action resta in sospeso ed esce da sé
   al ritorno; dopo un deploy non esiste più (#301, #341).
   - Un «Esci» che sta già nell'HTML del server è un `<form>` vero, col `form` del
     hook. Perché: prima dell'idratazione un `onClick` non fa niente.
8. ⚠️ **Ogni `signOut()` scrive il suo ambito, mai il default** (#292):
   - `local` per «Esci» e «Hai dimenticato il PIN?». Toglie la sessione da qui anche
     a servizio giù: un `error` non vuol dire «sei ancora dentro», come con `global`;
   - `global` dopo il recupero della password e l'eliminazione dell'account;
   - `others` per «Esci dagli altri dispositivi», dopo `requireLiveUser()`. Perché: se
     questa sessione è già chiusa, auth-js legge il rifiuto come riuscito, e si direbbe
     «Fatto» con gli altri ancora dentro. Lo si dice su `/sign?sessione=chiusa`, perché
     la pagina se ne va con la sessione, e una frase nella conferma sparirebbe con lei.
9. **Un dispositivo fatto uscire può restare dentro fino a un'ora**, e il testo lo dice.
   Perché: il token d'accesso si verifica in locale, e vale finché non scade.
10. ⚠️ **Gli altri account del dispositivo stanno in `seichi-portachiavi`** (#292), un cookie
    httpOnly coi loro refresh token: `lib/portachiavi.ts` e `lib/portachiavi-server.ts`.
    - Il refresh token è una credenziale: mai nei log, mai in ciò che torna al client.
    - Una chiave si rinnova solo col client usa e getta (`createDisposableClient()`).
      Perché: se GoTrue la rifiuta e il token d'accesso dell'attivo è scaduto, il client dei
      cookie toglie la sessione dell'attivo.
    - Un refresh token vale una volta: il nuovo va nel cookie prima di ogni altro passo.
    - Id ed email si prendono da GoTrue, mai dal cookie: è solo un'etichetta.
    - Si toglie una chiave solo se la sessione è finita (`isEnded()`). Con la rete giù o
      troppi tentativi resta: toglierla direbbe il falso.
    - Togliere un account lo revoca sul server, non lo dimentica soltanto.
11. **Il cambio account passa solo da `activate()`**, che toglie ciò che era
    dell'account di prima. Un cookie nuovo che dipende dall'utente si aggiunge lì.
12. ⚠️ **I layout dell'app montano `StaleTabGuard`** (#292): una scheda rimasta sull'account
    di prima va in home, e intanto non risponde. Perché: la sessione è una per tutto il
    browser, e ciò che si salvava lì finiva sull'account nuovo.
    - Chi è attivo lo dice il cookie di sessione (`activeUserId()`), solo per accorgersene:
      non è verificato. Mai un cookie in più per lo stesso dato: il primo punto che
      dimentica di scriverlo farebbe ricaricare la pagina all'infinito.

## Password, email, eliminazione

1. **Recupero password.**
   - Il form risponde sempre «inviato».
   - Dice un guasto solo con `status === 0`: GoTrue risponde 500 solo per gli
     indirizzi registrati, e dirlo farebbe del form un oracolo.
   - Il marcatore di recupero (`lib/recovery.ts`, cookie httpOnly di 15 minuti)
     lo pretende `/reimposta-password`, e si brucia dopo. ⚠️ Porta l'id dell'account del
     link: un modulo rimasto aperto cambiava la password di chi era entrato dopo (#292).
   - `resetPassword()` fa `redirect()` invece di tornare al client.
2. **Cambio email**: `emailRedirectTo` è `/email-confermata`, non `/callback`,
   perché non è un flusso PKCE.
3. **Operazioni sensibili**: riautenticazione in ogni action. Gli account
   solo-OAuth non cambiano email né password, e per eliminarli resta solo
   l'indirizzo digitato (debito, #40).
   - Senza rete non partono, e lo si dice accanto al bottone (`useIsOffline()`).
     Perché: Next terrebbe l'action in sospeso, e cambierebbe la password o
     eliminerebbe l'account da sé al ritorno della rete, anche ore dopo (#341).
   - Eliminare un account già eliminato (`gone`) porta a `/welcome`, non a un
     errore. Perché: se si perde la risposta Next ripete l'action da solo, e si
     leggeva «Non autenticato» con l'account già sparito (#341).
4. **Limiti noti** (#40): un link aperto in un altro browser fallisce (PKCE), e
   il marcatore si basa sul solo `next`. Si chiudono entrambi con un SMTP
   personalizzato e `/auth/confirm` con `token_hash`.
5. **Gli errori di GoTrue passano da `authErrorMessage()`**: rete, troppi
   tentativi, email non confermata e credenziali sbagliate sono frasi diverse.
