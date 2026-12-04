# Fase 30a — le fondamenta della v2 (#241)

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Cosa (2026-12-04)

Il primo pezzo di codice della Fase 30 (#225), prima di ogni schermata: i
token e i pezzi di `docs/design/zen-glass-v2.md`, così le PR 30b-30g
compongono invece di inventare. Solo codice e documentazione: nessuna
migration.

- **Geist applicato** (D1): `--font-sans` in `@theme inline` punta a
  `--font-geist-sans`. Il root layout caricava il font dalla Fase 1, ma nessuna
  regola lo leggeva.
- **La scala**: sei misure di testo come token con interlinea e peso
  (`text-hero`, `-title`, `-section`, `-body`, `-note`, `-caption`), le due
  dell'importo, i raggi `rounded-card`, `rounded-inner`, `rounded-glass`.
- **Il tema scuro *sumi*** (D2), al posto del blu notte.
- **I materiali** (D12) come utility: `surface-glass`, `surface-stone`,
  `surface-float`, `surface-sheet`, `surface-selected`, `field-ring`.
- **I pezzi**, uno per tipo, in `components/UI/`; i vecchi `Button` e
  `PageHeader` in `components/UI/legacy/`.
- **`/pezzi`**, il catalogo, solo in `next dev`.

### I valori vengono dai canvas, non dalla v2

La v2 dava per il *sumi* «valori indicativi, da fissare nel mockup». I canvas
approvati su Claude Design si leggono come artifact (`project/Main.dc.html`):
home, Impostazioni e «Dove l'app si presenta» dichiarano gli stessi token in
un oggetto `light` e uno `dark`, identici fra i tre. La 30a li ha presi da lì
invece di ricavarli.

Una prima strada li ricavava da sé: la tinta degli accenti chiari in OKLCH, con
la luminosità alzata fino a 5:1 sulle superfici scure. Ne uscivano valori
vicini a quelli del canvas (`#89a57d` contro `#93ad85` per il verde), ma il
canvas è ciò che Jomar ha approvato guardandolo. Lo script è servito a
**misurare** i valori del canvas, che reggono tutti:

| | caso peggiore |
|---|---|
| testo `#ece6da` | 10,4:1 |
| secondario `#a59d8e` | 4,8:1 |
| accenti (anche inchiostri) | da 4,8:1 (murasaki) a 5,8:1 (kin) |

Il caso peggiore è sul più chiaro fra i tre stop del fondo, la pietra sopra
ciascuno, il vetro, il pannello e il fondo della voce scelta.

### Decisioni

- **Il raggio del vetro è 28**, il quarto. La v2 diceva «tre raggi» in §7 e 28
  al vetro in §3, e il mockup della home usa 28: si è corretta la v2.
- **Vetro e pietra non sono colori.** `audit:tokens` tratta `stone` come una
  tavolozza di Tailwind (controllo B), e un `bg-stone` sfuggirebbe. Ma la
  ragione vera è un'altra: una superficie è fondo, anello e ombra insieme, e
  un colore separato permetterebbe di comporne metà. Esistono solo come
  utility `surface-*`.
- **Il vetro della pagina non sfoca.** Sotto c'è il fondo fermo (D8), e a 0,86
  di opacità una sfocatura non cambierebbe un pixel, mentre `backdrop-filter`
  apre un contesto di impilamento. La sfocatura resta a ciò che galleggia sopra
  contenuto che scorre, nei tre livelli di `stili.md`.
- **I token di prima sono ritinti, non tolti.** In scuro il bianco freddo
  `(230, 233, 239)` diventa la carta `(236, 230, 218)` con le stesse opacità:
  le schermate non ancora passate alla v2 diventano *sumi* da sole, e nessuna
  regola nuova serve a tenerle in piedi.
- **I pezzi vecchi in `legacy/`, con gli stessi import aggiornati.** Così i
  nomi buoni vanno ai pezzi della v2, e la 30a non cambia le 18 pagine che
  usano i vecchi: «niente cambia ancora nelle schermate» (#241).
- **Il catalogo è una pagina, non un test.** Un pezzo che nessuna schermata usa
  arriverebbe su master senza che nessuno l'abbia visto. `/pezzi` risponde 404
  fuori da `next dev` e sta in `PUBLIC_PATHS`, perché si guardi senza account.
  I due temi stanno affiancati mettendo `.dark` su un contenitore, come
  `.paper`: funziona perché nessun pezzo usa la variante `dark:` di Tailwind.

### Cosa si è mosso da solo

Geist e il *sumi* cambiano ogni schermata senza toccarne il codice, ed era
voluto. Con loro si sono spostate le copie del colore scuro fuori dal CSS,
dove `globals.css` non arriva:

- lo `style` inline di `<html>`, contro il lampo bianco di iOS;
- `theme_color` del manifest;
- gli splash di iOS, rigenerati: cambiano solo gli otto scuri, i chiari sono
  identici byte per byte.

Il germoglio dello splash resta fino alla 30g, che porta l'ensō.

### Collaudo

- **Geist**: `getComputedStyle(body).fontFamily` dà `Geist` su home,
  Movimenti, Conti e Impostazioni, nei due temi, a 414 e a 1440, su una build
  di produzione. **Controprova** sulla build di master: `-apple-system`.
- **`audit:tokens`**: il controllo A segnalava `--font-geist-sans` come
  orfana, perché la definisce next/font. Ora l'audit le legge dalle chiamate
  `variable:` di `app/layout.tsx`. **Controprova**: rinominata la variabile
  nel layout, il controllo torna rosso.
- **`/pezzi`**: 200 in sviluppo, 404 su `next start`.
- **Screenshot** prima e dopo delle quattro pagine, nei due temi e alle due
  larghezze, con un account di prova registrato ed eliminato dall'app
  (`collauda-app`); il login risponde poi `invalid_credentials`.
- Il bump di Playwright della #237 voleva il suo browser:
  `npx playwright install chromium`.

### Aperto, per le PR delle schermate

- **L'altezza del bottone secondario dentro una card**: la v2 dice 52 sul
  telefono per entrambi i bottoni, il canvas della home usa 44 per «Nuovo
  movimento» dentro Primi passi e lo stato vuoto. `Button` segue la v2; la 30b
  decide se serve una misura compatta, scrivendo perché.
- **I centesimi della cifra protagonista** (24 nel canvas) non hanno un token:
  il catalogo li scrive a mano. Li fissa la 30b, che è la prima a usarli.
- **Il chiaro non è stato toccato**, ed è sotto soglia in due punti già prima:
  il testo secondario `#6b6558` dà 4,4:1 sul fondo della voce scelta
  (`--selected`) e sul fondo del gradiente in basso; `--ink-midori` 3,9:1 sullo
  stop più scuro del fondo. Sulla pietra, dove stanno le righe, regge. Da
  rimisurare quando le schermate mettono testo su quei fondi.
