---
paths:
  - "app/sw.ts"
  - "app/~offline/**"
  - "app/manifest.ts"
  - "app/favicon.ico"
  - "app/layout.tsx"
  - "lib/offline-revision.mjs"
  - "scripts/build-sw.mjs"
  - "scripts/audit-pwa-cache.mjs"
  - "scripts/generate-pwa-*.mjs"
  - "next.config.ts"
  - "proxy.ts"
  - "components/features/PwaStatus.tsx"
  - "components/UI/BootSplash.tsx"
  - "lib/offline-notes*.ts"
  - "components/features/Offline*.tsx"
  - "components/features/useOfflineNotes.ts"
  - "components/features/useIsOffline.ts"
  - "components/features/NotedSheet.tsx"
  - "components/features/HomeNoted.tsx"
  - "app/(main)/viaggi/OpenTripsBookmark.tsx"
  - "tests/e2e/*senza-rete.spec.ts"
---

# PWA, avvio e splash

Storia: `docs/storia/fase-25-pwa`, `issue-127-pwa-audit`, `splash-avvio`,
`issue-233-sw-statico`, `issue-260-residui-telefono`, `issue-263-icone`,
`fase-viaggi-senza-rete`, `issue-351-annotare-ovunque`.

1. **Si usa Serwist, non `next-pwa`.**
   - La registrazione la fa `<SerwistProvider>` (`@serwist/turbopack/react`)
     nel root layout, spenta in `next dev`.
   - `reloadOnOnline` e `cacheOnNavigation` sono spenti: il primo ricaricherebbe
     la pagina sotto le dita a ogni ritorno della rete.
2. ⚠️ **Il worker è un file generato da `next build`, mai una route.**
   `scripts/build-sw.mjs`, chiamato da `compiler.runAfterProductionCompile`,
   scrive `public/sw.js` e la sua mappa (ignorati da git). Perché: la route di
   `@serwist/turbopack` portava il tag `_N_T_/layout`, ogni
   `revalidatePath("/", "layout")` la faceva rieseguire su Vercel, e a runtime
   ricompilare il worker falliva o, peggio, dava un precache vuoto (#233).
   - Le opzioni del precache stanno scritte in `build-sw.mjs`, non lasciate ai
     default della libreria.
   - Un avviso del precache ferma la build: un file che manca dal precache
     manca offline.
   - La PWA si prova su `next start`: in sviluppo non c'è worker.
3. ⚠️ **Nessuna pagina applicativa in cache**: ogni pagina è dinamica e porta
   dati finanziari.
   - Il precache contiene solo `/_next/static/**`, icone, splash e `/~offline`.
   - Fuori resta la mappa delle tappe (`mapFiles()` in `build-sw.mjs`), e
     l'audit rifiuta ogni voce oltre i 600 KB. Perché: ogni telefono la
     riscaricherebbe a ogni versione, e offline una mappa non c'è. Una cosa
     pesante che serve a una pagina sola si esclude allo stesso modo.
   - Un file di build si cerca in tutto `static/`, mai in `static/chunks/`:
     su Vercel chunk e media stanno in `static/immutable/`. Perché: la CI era
     verde e il deploy cadeva (#320).
   - `runtimeCaching` ha una rotta sola, `NetworkOnly` sui documenti, che esiste
     per agganciare il fallback offline: i `fallbacks` da soli non scattano.
   - Niente `defaultCache`.
4. **Il worker ascolta per conto suo solo `push` e `notificationclick`** (`notifiche-telefono.md`).
   **`npm run audit:pwa-cache` legge il worker compilato** (`public/sw.js`) con
   un parser vero e la source map. Fallisce su ogni strategia che scrive in
   cache, su un altro ascoltatore, su un plugin, su uno spread e su ogni forma che non sa leggere. Si
   collauda con varianti del worker iniettate. In CI gira su tutt'e due le build,
   anche quella coi file dove li mette Vercel. Perché: un'esclusione scritta per
   `static/chunks/` lascia verde la prima e porta la mappa nel precache (#332).
5. **La revisione di `/~offline` è l'hash delle ALTRE voci del precache**
   (`lib/offline-revision.mjs`, in una `manifestTransforms`): cambia a ogni
   build, o il worker terrebbe un HTML che chiede chunk già tolti.
6. **`/~offline` sta in `PUBLIC_PATHS`**, o il worker precacherebbe la pagina di
   login. Manifest, icone e `/sw.js` sono esclusi dal matcher del proxy, per
   nome intero: senza, il worker andrebbe a `/welcome`, e un worker rediretto
   non si installa.
7. **L'avviso «nuova versione» compare solo se prima c'era un controller**:
   `clientsClaim` fa scattare `controllerchange` anche alla prima installazione.
   Mai un `location.reload()` automatico.
8. **Il manifest è dinamico** (tema e lingua dai cookie). I colori sono hex
   duplicati da `globals.css`, perché un manifest non legge `var()`.
9. **L'avvio su iOS** ha tre difese, una per istante:
   - `apple-touch-startup-image` per ogni modello, con la lista duplicata fra
     `scripts/generate-pwa-splash.mjs` e `generateMetadata()`;
   - `<meta name="color-scheme">` da `generateViewport()`;
   - uno `style` inline su `<html>` con lo sfondo del tema.

   Il bianco che resta prima del primo byte è latenza di rete: si toglierebbe
   solo con un app-shell in cache, scartato.
10. **`BootSplash` vive nel root layout, senza JavaScript**: un `loading.tsx`
    accenderebbe il prefetch delle rotte dinamiche.
11. **`esbuild` è quello nativo**, mai `esbuild-wasm`: quello WASM non digerisce
    il carattere `⠀` nel percorso del progetto.
12. **Su iOS, Safari e l'app installata non condividono `localStorage`**: un dato
    scritto da Safari non arriva all'icona sulla home.
13. **Ogni cambiamento si prova dal telefono**, sulla PWA reinstallata: un
    cambiamento «che non si vede» va escluso come cache prima di dare la colpa
    al codice. `registration.active` esiste già in `activating`: chi conta il
    precache aspetta `activated`, o vede le voci del worker precedente.
14. **L'icona è una sola, sumi, per entrambi i temi** (v2, D20): niente varianti
    scure con `media` sull'`apple-touch-icon` né nel manifest. Perché: iOS non
    le legge, le icone scure e colorate sono delle app native; e la versione
    scura che a volte costruisce da sé non è arrivata sull'iPhone, né con
    l'ensō in inchiostro né in verde (#260).
15. **Le icone le genera tutte `scripts/generate-pwa-icons.mjs`**, favicon
    compreso: niente `app/icon.*` né `app/apple-icon.*`. Perché: `icons` in
    `generateMetadata()`, che serve agli splash, spegne i link di quei file
    senza un avviso, e l'icona non arriva alla pagina (#263). L'icona per iOS
    sta in `icons.apple`; `app/favicon.ico` lo aggiunge Next da sé.

## Annotare senza rete (#309, #351)

1. ⚠️ **Di ciò che è annotato `/~offline` dice solo quante spese sono**, mai un importo, una
   valuta o una nota. Perché: si apre senza PIN, e l'archivio (`lib/offline-notes.ts`) è in chiaro.
2. ⚠️ **Un'annotazione ha già l'id della sua spesa o del suo movimento, e si toglie dal telefono solo
   dopo il sì del server.** Perché: tolta prima, se la rete cade la spesa è persa; con un id nuovo,
   una conferma ripetuta ne fa due. Per questo chi conferma non offre «Ripeti»: una regola quell'id
   non lo prende.
3. **Le annotazioni sono di un account** (`seichi-offline-notes:<id>`): restano all'uscita e se ne
   vanno con lui (`DeleteAccountFlow`). Chi può annotare lo dice il segnalibro, che si toglie dove
   finisce ogni uscita. Una via d'uscita nuova monta `ClearOfflineBookmark`.
4. **`/~offline` è un HTML uguale per tutti**, scaricato col worker: ciò che dipende dal telefono lo
   decide il browser (`useOfflineBookmark()`), nel posto già tenuto, e i link ricaricano (`reload`).
   Perché: con `next/link` un tocco resta in sospeso e al ritorno della rete porta via la pagina.
5. **Che la rete manchi lo dice `useIsOffline()`**: Next o il browser. Perché: Next la dà per
   tornata se una sua prova non fallisce in 200 ms.
6. **`outside` dice «fuori dal viaggio»; senza, l'annotazione è di un viaggio** (`trip`), e diventa un
   movimento solo se quello si è chiuso (`noteTrip()`). In un'altra valuta l'importo si chiede alla
   conferma. Perché: Seichi non converte.
7. ⚠️ **Chi conferma controlla che l'altra parte non l'abbia già salvata** (`savedInTrip`,
   `savedAsMovement`). Perché: il movimento di una spesa di viaggio ha un id suo, e l'id
   dell'annotazione da solo non ferma il doppione.
