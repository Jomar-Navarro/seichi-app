---
paths:
  - "lib/portachiavi*.ts"
  - "lib/active-user*.ts"
  - "lib/cambio-account*.ts"
  - "lib/after-sign-in.ts"
  - "app/auth/cambio/**"
  - "app/auth/signout/**"
  - "app/(main)/cambio-account-actions.ts"
  - "components/features/StaleTabGuard.tsx"
  - "components/features/DeviceAccount*.tsx"
  - "components/features/SettingsAccounts.tsx"
  - "components/features/SignInSheet.tsx"
  - "components/features/ExitDialog.tsx"
  - "components/features/useAccountSwitch.ts"
  - "components/features/useExit.ts"
  - "components/features/useSignOut.ts"
  - "components/features/ProfileMenu.tsx"
---

# Più account sullo stesso dispositivo

Storia: `docs/storia/issue-292-portachiavi`, `issue-292-scheda-indietro`,
`issue-292-interfaccia`. Accesso, uscita e sessione: `auth.md`. «Conto» è un luogo dove sta
il denaro, «account» è chi entra: nel codice `AccountSheet` e simili sono dei conti.

## Il portachiavi

1. ⚠️ **Gli altri account del dispositivo stanno in `seichi-portachiavi`** (#292), un cookie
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
2. **Il cambio account passa solo da `activate()`**, che toglie ciò che era
   dell'account di prima. Un cookie nuovo che dipende dall'utente si aggiunge lì.
3. ⚠️ **I layout dell'app montano `StaleTabGuard`** (#292): una scheda rimasta sull'account
   di prima va in home, e intanto non risponde. Perché: la sessione è una per tutto il
   browser, e ciò che si salvava lì finiva sull'account nuovo.
   - Chi è attivo lo dice il cookie di sessione (`activeUserId()`), solo per accorgersene:
     non è verificato. Mai un cookie in più per lo stesso dato: il primo punto che
     dimentica di scriverlo farebbe ricaricare la pagina all'infinito.

## L'interfaccia

1. ⚠️ **Cambiare e aggiungere passano dalla route `/auth/cambio`, mai da una server action**
   (`requestSwitch()`), e poi da una pagina intera. Perché: un'action che scrive cookie
   ridisegna la pagina di prima coi dati dell'altro, e senza rete resta in coda: si
   cambierebbe account da soli al ritorno. Togliere un account resta un'action: l'attivo non
   cambia, e serve l'elenco nuovo.
2. ⚠️ **Nel foglio d'accesso mai «Password dimenticata?».** Perché: il link dell'email apre
   l'altro account al posto di quello in uso, senza metterlo nel portachiavi.
3. **Un «Esci» usa `useExit()`**, che con più account chiede da quale. Il velo del PIN usa
   `useSignOut()`. Perché: il PIN copre tutti gli account, e chi lo dimentica esce da tutti.
   - Un comando che cambia account o esce si spegne con `switching` o `disabled`, e il suo
     pannello non si chiude finché la richiesta è in corso (`onClose` torna `false`:
     `react.md`). Perché: non si annulla, e due insieme riscrivono gli stessi cookie.
4. **L'elenco viene da `useDeviceAccounts()`**: lo legge il layout, dai soli cookie. Nome e
   foto sono un'etichetta di quando l'account è stato messo da parte: possono essere vecchi, e
   una foto che non c'è più torna alle iniziali.
   - Ciò che si aggiunge a una chiave ha una lunghezza massima (`toLabel()`). Perché: un cookie
     oltre i 4096 byte il browser lo butta, e con lui ogni account.
