# #263 — il favicon e l'icona per iOS che non arrivavano alla pagina

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

Trovato con la #260 e chiuso il 2026-12-10. Parte della Fase 30 (#225).

### Il difetto

Dalla Fase 25 c'erano due file che disegnavano l'icona, `app/icon.tsx` (la
scheda del browser) e `app/apple-icon.tsx` (iOS). Da quando ci sono gli splash
(`b0fd45e`, 2026-09-10) nessuno dei due link era in nessuna pagina:

- **la scheda del browser** mostrava `app/favicon.ico`, il triangolo di Vercel
  del template di partenza, dal primo commit del progetto;
- **iOS** non trovava un `apple-touch-icon` dichiarato e ripiegava sul percorso
  fisso `/apple-touch-icon.png`, che per fortuna c'era: l'icona sulla Home era
  giusta per questo, non per il file che diceva di farla.

**La causa**, letta in Next 16.5 (`lib/metadata/resolve-metadata.js`): i link
dei file `icon` e `apple-icon` si aggiungono solo `if (!resolvedMetadata.icons)`.
`generateMetadata()` scriveva `icons: { other: … }` per gli splash di iOS, e
bastava quello a spegnerli tutti e due, senza un avviso. `favicon.ico` segue
una strada sua e arriva comunque. La documentazione installata (`app-icons.md`,
`generate-metadata.md`) non lo dice.

Nessun controllo poteva accorgersene: la build elencava `/icon` e
`/apple-icon`, e i due percorsi rispondevano 200 con l'ensō giusto. Si erano
verificati quelli, non l'`<head>`.

### La scelta: una fonte sola, i file statici

Tutte le icone le genera `scripts/generate-pwa-icons.mjs`, e si dichiarano in
tre posti: `app/favicon.ico` lo aggiunge Next, `apple` sta in `icons` accanto
agli splash, le altre nel manifest. Sono usciti `app/icon.tsx`,
`app/apple-icon.tsx`, `lib/pwa-icon.tsx` (il loro disegno; `TSUKI` è passato in
`app/manifest.ts`, l'unico che lo usava) e le due voci del matcher del proxy.

- **Scartato: tenere i file generati** e dichiararli in `icons` a mano, o
  spostare gli splash fuori da `icons`. Sarebbero rimasti due disegni della
  stessa icona (128 px di segno in uno, 126 nell'altro), e iOS avrebbe preso un
  file diverso da quello provato sull'iPhone nella #260. Così invece il PNG è
  lo stesso, byte per byte.
- **Scartato: togliere `favicon.ico`.** I browser lo chiedono a quel percorso
  anche senza un link.

### Il favicon

Tre misure in un `.ico`: 16, 32 e 48. Il segno prende tutto il suo viewBox (che
ha già un margine), non lo 0.7 delle altre icone: a 16 px il cerchio sarebbe di
9. Il contenitore lo scrive lo script, perché `sharp` non fa `.ico` e venti
righe non valgono una dipendenza.

Le voci sono PNG in RGBA: Turbopack rifiuta le altre («The PNG is not in RGBA
format!») e ferma la build. Provato togliendo il canale alfa.

### Collaudo

- **`tests/e2e/icone.spec.ts`**: i link dell'`<head>` (favicon, iOS, 16 splash),
  che ognuno risponda con un'immagine, e il disegno letto dai pixel (angolo e
  centro sumi, il tratto a sinistra, in alto e in basso, l'apertura in alto a
  destra). Controprove: il codice di prima, il favicon di Next, gli splash
  tolti, ognuna rossa per la sua ragione.
- **Due errori della verifica, non dell'app.** La prima versione contava
  quanta parte del riquadro è tratto, con una soglia inventata del 5%: l'ensō
  dell'icona per iOS ne occupa il 4,7. Ora guarda la forma. E la controprova
  sull'RGBA era verde perché togliere `ensureAlpha()` non toglie l'alfa: sharp
  la scrive già da un SVG. La mutazione vera è `removeAlpha()`.
- **In un browser**: Chromium, aperta `/welcome` su una build di produzione,
  mostra l'ensō accanto a «Seichi» in `chrome://history`, che usa il favicon
  scelto dal browser e non quello che gli si passa. Funziona anche headless.
