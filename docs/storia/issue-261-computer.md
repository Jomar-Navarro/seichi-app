# #261 — il computer: pagine che riempiono lo schermo

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

Fase 30 (#225). Sugli schermi di Jomar (1718 e 3440 px) molte pagine erano una
colonna stretta in mezzo al vuoto. Scheda: `docs/design/schede/computer.md`;
canvas «Seichi · Il computer (Fase 30, #261)», 16 tavole, approvato il
2026-12-09 con tre scelte: Impostazioni con l'elenco e la sottopagina
affiancati (variante A), l'ingrandimento sugli schermi grandi, la colonna dei
versamenti in Obiettivi. Le regole generali sono D21 e D22 nella v2.

Il lavoro è diviso in pezzi, una PR ciascuno.

### 1 · La larghezza e l'ingrandimento (D22)

**Il contenitore** delle pagine passa da `lg:max-w-6xl` (1152 con i margini)
a `lg:max-w-360` (1440). Fra 1024 e 1279 non cambia niente: lo spazio a destra
della barra laterale è comunque più stretto di 1152. A 1440 di finestra
nemmeno (lo spazio è 1184). Da 1920 la pagina arriva al tetto.

**L'ingrandimento**: `.app-scale` sul contenitore del layout `(main)` porta
`zoom: var(--app-zoom)`, con `--app-zoom` a 1,25 da 2200×1100. L'altezza nella condizione, come per
`.auth-scale` della #247. Il primo giro aveva un secondo gradino, 1,5 da
3000×1300: sul suo 3440×1328 Jomar lo ha visto troppo grande, ed è uscito.

**Scartato**: ingrandire con la misura del carattere della radice. Le misure
dell'app sono in px (i token del testo e più di 300 valori arbitrari), quindi
`rem` avrebbe ingrandito una parte sì e una no.

**Cosa moltiplica lo zoom, e non dovrebbe.** Provato su una pagina minima in
Chromium, Firefox e WebKit, con lo zoom sulla radice e su un contenitore: in
entrambi i casi è lo stesso.

- **Le unità della finestra**: dentro un antenato con `zoom: 1.25`,
  `min-height: 100dvh` diventa 1800 px su una finestra di 1440, e ogni pagina
  corta scorreva di un quarto. Ogni altezza in `dvh` dentro l'app si divide
  per `--app-zoom`: una regola in `globals.css` per `min-h-dvh`, e a mano le
  cinque classi arbitrarie (il pannello del movimento, i fogli, le tendine di
  `Select`, le notifiche). La stessa cosa per il `min-h-lvh` del layout, che
  è passato dentro `.app-scale`.
- **Le posizioni calcolate da JavaScript**: `getBoundingClientRect()` e
  `innerWidth` danno misure già ingrandite, e un valore scritto in uno `style`
  lì dentro viene ingrandito di nuovo. Un menu messo a `rect.bottom` finiva
  1,25 volte più in basso. `lib/app-zoom.ts` riporta le misure a quelle del
  layout (`layoutRect()`, `layoutViewport()`), e le usano `ChoiceMenu`,
  `RowMenu` e `NotificationBell`. `Select` confronta solo sopra e sotto, e lì
  il rapporto non cambia. `currentCSSZoom` lo direbbe da sé, ma WebKit non lo
  ha: la fonte è la variabile.

**Recharts non ne soffre**: a 2560, nei tre browser, passare sul grafico sopra
«Ago» e «Ott» apre il tooltip del mese giusto. La ciambella calcola la
posizione del suo tooltip con le coordinate di Recharts, interne al grafico.

**Collaudo** (build di produzione, account di prova poi eliminato):

- `--app-zoom` 1 a 1024, 1440 e 1920; 1,25 a 2560×1440 (e, con il primo giro, 1,5 a 3440×1440);
  nessuno scorrimento orizzontale. Home, Movimenti, Analisi, Impostazioni e
  Obiettivi non scorrono più della loro altezza vera.
- La tendina della valuta a 2560 si apre attaccata alla riga. **Controprova**:
  con il calcolo di prima, a 2560 si apriva 145 px più in basso (793 invece
  di 647), e a 1440 identica.
- Il pannello del movimento a 2560 è alto 975 (780 × 1,25), a 3440 1170.

**Un incidente del collaudo**: un giro sul server di sviluppo, con la
sessione salvata, ha consumato il token di rinnovo senza risalvarlo. Al giro
dopo Supabase ha revocato la sessione, come avverte lo skill
`collauda-app`. Si rientra dal form di login, con le credenziali di
`account.json`.
