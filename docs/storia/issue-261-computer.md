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
  `RowMenu`, `NotificationBell` e `Select`. Il primo giro aveva lasciato fuori
  `Select`, pensando che confrontare lo spazio sopra e sotto non cambiasse
  con lo zoom: la code review della PR ha visto che i due margini fissi
  (`NAV_CLEARANCE`, `MIN_ROOM`) sono in misure del layout, e a 1,25 la
  tendina vicino al fondo poteva aprirsi dalla parte sbagliata. `currentCSSZoom` lo direbbe da sé, ma WebKit non lo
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

### 2 · Impostazioni: l'elenco e la pagina affiancati (D21)

Da 1280 `app/(main)/impostazioni/layout.tsx` tiene l'elenco a sinistra (360)
e la sottopagina a destra, larga al massimo 560, allineata a sinistra e senza
freccia indietro. A `/impostazioni` il pannello è «Generali», con Preferenze
e Budget (variante A). L'indirizzo segue la scelta: il tasto indietro del
browser torna alla sottopagina di prima.

**L'elenco in un posto solo**: i gruppi (Account, Dati, Sicurezza, il gruppo
finale) stanno in `components/features/SettingsIndex.tsx`. Li montano la
pagina del telefono e l'elenco del computer: una riga aggiunta compare in
entrambi. La lettura (`loadSettingsIndex`) è dietro `cache()`, e anche
`getAccountContext()`: su `/impostazioni` e nelle sottopagine con
l'account, layout e pagina girano nello stesso render.

**Il costo sul telefono**: il layout legge l'elenco solo dove la barra
laterale si vede (`SIDEBAR_COOKIE`, il criterio del suo footer). Fra 1024 e
1279 lo legge e lo nasconde: il cookie sa di `lg:`, non di `xl:`.

**Il PIN sul computer**: senza un PIN, la riga è spenta e dice «Su telefono e
tablet»; il nome si tocca per la frase di `appLock.computerUnavailable`. Il
criterio resta l'input (`isComputer()`, #125), non la larghezza: un iPad
Pro in orizzontale vede l'elenco affiancato e il PIN normale. Vale anche
sotto 1280, su un computer con la finestra stretta. Due conseguenze:

- `PinLockStatus` è sparito nella riga nuova, e il PIN ora **annuncia i suoi
  cambi** (`subscribePin` in `lib/app-lock.ts`): l'elenco resta montato
  accanto a `/impostazioni/blocco`, e senza l'annuncio direbbe «Spento»
  dopo un PIN appena impostato.
- A 1024, in una colonna da ~332, «Blocco con PIN» andava a capo a metà accanto
  a «Su telefono e tablet». Ora il nome resta intero, e a capo va il valore.

**Il contenitore delle sottopagine** sta in `impostazioni/layout-classes.ts`.
Da `xl:` toglie l'altezza minima, così «Aggiungi ricorrente» e il «Continua»
di Importa seguono il contenuto invece di restare in fondo alla finestra.
⚠️ `xl:min-h-0!` con il punto esclamativo: `.app-scale .min-h-dvh` (lo zoom
del pezzo 1) ha due classi di specificità e batterebbe l'utility. Importa e
Categorie sono larghe quanto il pannello; le categorie stanno su due colonne.

Accanto all'elenco i titoli delle sottopagine, ancora con la `PageHeader` di
prima (30 a 600), prendono la misura della v2 (28): affiancati a
«Impostazioni» stavano 5 px più in basso.

**Collaudo** (build di produzione, account di prova poi eliminato):

- 414 e 1024, prima e dopo, scatto per scatto: le sette sottopagine identiche
  al pixel. Su `/impostazioni` cambia la sola riga del PIN, perché un browser
  senza touch è un computer; con il touch (1366, iPad Pro) la riga resta un
  link.
- 1440 e 2560: l'elenco largo 360 (450 con lo zoom 1,25), la voce attiva
  segue la pagina e il tasto indietro, il pannello è largo 560, nessuna
  freccia, nessuno scorrimento orizzontale, nessun id doppio. Il tema scuro a
  1440.
- **Controprove**: tolto `xl:min-h-0!`, «Aggiungi ricorrente» torna da y=252
  a y=880, in fondo alla finestra da 900. Un PIN scritto in questa scheda
  cambia la riga in «Attivo» all'istante, e toltolo torna «Su telefono e
  tablet».

**Non era centrato**, e il collaudo non l'aveva visto. Il layout teneva il
tetto delle altre pagine (1440); dentro, elenco e pannello occupano 968,
allineati a sinistra, e il vuoto finiva tutto a destra: 270 a sinistra e 760
a destra a 2560. Lo scatto a 2560 c'era ed era stato aperto, ma il collaudo
guardava se i pezzi c'erano, non se il blocco stava al centro: l'ha visto
Jomar sul suo 3440×1313. Ora il contenitore è largo quanto il suo contenuto
(`xl:max-w-262`, 1048 con i margini), e torna a 1440 solo con una
sottopagina larga, che lo dichiara con `data-settings-wide` (Importa,
Categorie; `xl:has-data-settings-wide:max-w-360`).

Collaudato **misurando i due vuoti**, fra la barra laterale e l'elenco e fra
il pannello e il bordo, su `/impostazioni`, Password, Importa e Categorie, da
1280 a 3440×1313: uguali al pixel ovunque (955 e 955 a 3440; 40 e 40 con le
pagine larghe a 1440). **Controprova**: tolto `xl:max-w-262` nel browser, a
3440 il blocco si sposta tutto da una parte (50 e 1860).

**Più vuoto e più brutto di prima**: così Jomar ha visto Impostazioni centrata,
sul suo 3440. «Generali» a destra dell'elenco mostrava due gruppi stretti
dove master ne mostrava sei, e i moduli da 560 lasciavano vuoto il resto. In
più il blocco saltava da una parte all'altra passando da Password a Importa,
perché ogni pagina dava al contenitore una larghezza sua. Scelta di Jomar fra
tre strade (l'indice pieno, l'elenco ovunque con il pannello pieno, tutto
come su master): **l'indice pieno, poi affiancato**.

- A `/impostazioni` la pagina è quella di master, con tutti i gruppi su due
  colonne a tutta larghezza; l'elenco non si monta. «Generali» non c'è più.
- Aperta una sottopagina, l'elenco a sinistra e il pannello che riempie lo
  spazio accanto: 696 a 1440, 952 dal 1920.
- Il contenitore è sempre quello delle altre pagine (1440, centrato), quindi
  il blocco sta fermo fra una pagina e l'altra. Il titolo dell'elenco
  riporta all'indice, dove stanno Preferenze e Budget.

La variante A della scheda resta quella del mockup, ma il mockup era a 1440.
Ciò che a 1440 sembrava pieno, a 3440 con lo zoom 1,25 era vuoto: una tavola a
una larghezza non decide per le altre.

Collaudo: su sette pagine e sette larghezze (414-3440×1313) i due vuoti ai
lati sono uguali. La posizione dell'elenco è la stessa su tutte le
sottopagine a ogni larghezza. A 414 e 1024 è di nuovo tutto identico al pixel
a master, tranne la riga del PIN senza touch.
