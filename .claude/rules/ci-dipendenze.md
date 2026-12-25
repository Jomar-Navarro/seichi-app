---
paths:
  - "package.json"
  - "package-lock.json"
  - ".github/**"
  - "eslint.config.mjs"
  - "scripts/audit-eslint-rules.mjs"
  - "scripts/audit-security.mjs"
---

# Dipendenze e CI

Storia: `docs/storia/issue-151-dipendenze`, `issue-152-ci`,
`issue-155-test-unitari`, `issue-156-e2e`, `issue-332-ci-divisa`, `issue-354-semver`.

1. **Una dipendenza si aggiunge quando serve.** Si installa una versione uscita
   da qualche giorno, e la fissa il lock. Le maggiori arrivano da Dependabot una
   per volta, e si PROVANO su un ramo: non si giudicano dal numero di versione.
2. **`allowScripts` approva versioni esatte.**
   - Un aggiornamento con uno script d'installazione nuovo si legge, poi si
     approva con `npm approve-scripts <pkg>`.
   - Le voci dei pacchetti spariti si tolgono a mano.
   - La CI fallisce sulla frase `not yet covered by allowScripts`: il prefisso
     dell'avviso cambia fra le versioni di npm.
3. **`overrides["@serwist/turbopack"]` forza `zod` e `semver`** alla patch solo nel
   ramo di Serwist, che li fissa a versioni esatte; ognuno si toglie quando Serwist
   lo porta da sé (`npm ls zod`, `npm ls semver`). Perché: su una versione esatta né
   `npm update` né Dependabot possono chiudere l'avviso (#354). Il lock si scrive con
   npm 11.21.3 o più nuovo, o perde i campi `libc` che Dependabot scrive. Gli avvisi
   moderati di `glob` e `minimatch` sono accettati: arrivano da `@serwist/build`,
   da ESLint 10 e da typescript-eslint, e girano solo in build e nel lint, sui
   nostri file.
4. **ESLint 10 convive con plugin che dichiarano fino al 9.**
   - Sei regole vanno in crash (`import/order` e cinque di spaziatura JSX di
     react) e non vanno accese.
   - `npm run audit:eslint-rules` è la sentinella che le regole campione
     scattino ancora: quando cambia il preset di `eslint-config-next`, rileggi
     `EXPECTED`.
   - `strict-peer-deps` resta spento.
5. **TypeScript resta sotto la 6.1** finché typescript-eslint non la supporta
   (regola `ignore` in `dependabot.yml`). La 6.0 è adottata (#186, 2026-11-10).
6. **Node viene da `engines.node`** (24.x), letto da CI e Vercel. `@types/node`
   segue la stessa maggiore, alzata a mano.
7. **Gli avvisi alti si controllano sull'intero albero** (`npm run
   audit:security`): esbuild, Tailwind e Serwist girano in build anche su
   Vercel.
   - Un avviso alto SENZA una versione corretta entra nelle eccezioni di
     `scripts/audit-security.mjs`, con il perché è accettato qui e una
     scadenza. Perché: `verifica` è richiesto dalla protezione di `master`,
     e senza una via dichiarata un avviso che nessun aggiornamento può togliere
     blocca ogni PR (picomatch, 2026-11-18, storia in `issue-152-ci`).
   - Mai un'eccezione per un avviso che un aggiornamento chiude: si aggiorna.
   - La CI cade anche su un'eccezione scaduta o che non serve più: l'elenco non
     invecchia in silenzio.
8. **La protezione di `master` pretende `verifica`, `e2e` e `Vercel`**: rinominarne
   uno vuol dire aggiornare la regola del ramo.
   - `e2e` non prova niente da sé: riassume `database` e `scenari`, e un job nuovo
     del collaudo entra nei suoi `needs`. Tiene `if: always()` e vuole `success` da
     ognuno. Perché: per GitHub un job saltato è verde, e una parte rossa lo
     farebbe saltare (#332).
   - `Vercel` c'è perché l'anteprima può cadere con la CI verde (#320), e una
     migration già applicata resterebbe senza il codice che l'aspetta.
   - Le `NEXT_PUBLIC_*` della CI sono fittizie, quindi la sua build non è
     pubblicabile.
9. **Se la CI torna lunga si aggiunge una parte a `scenari`, mai un worker.** Perché:
   su una macchina più carica gli scenari del movimento cadono per i tempi. Il
   totale lo conta `strategy.job-total`: scritto a mano, una parte dimenticata non
   girerebbe più, in verde.
   - Prima si guarda quale parte è in coda. Playwright divide per numero di scenari,
     non per durata, e mette in fondo al progetto quelli con opzioni di avvio proprie
     (la mappa, lenta): per questo `telefono` è l'ultimo progetto della
     configurazione.
10. **In CI niente `apt`**: `playwright install` senza `--with-deps`. Perché: i runner
    hanno già le librerie dei browser, e una volta il giro è rimasto fermo dodici
    minuti a scaricare caratteri (#332).
11. **Un job che avvia Supabase riserva prima le sue porte**: il passo «Porte di
    Supabase», il primo di tutti. Perché: Linux dà quelle stesse porte alle
    connessioni in uscita, e una chiusa da meno di un minuto basta a non far partire
    il database, in un giro a caso (#332).
