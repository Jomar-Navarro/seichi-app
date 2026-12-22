# Fase 29b — Il foglio (#280)

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Cosa (2026-12-12)

Il secondo pezzo della Fase 29 (#71). Le fonti: `docs/design/schede/movimento.md`
(§4.1, §7, §8), il prototipo «Seichi · Il movimento», D28 della v2. Nessuna
migration, nessuna dipendenza nuova.

- **I fogli salgono con la molla** (risposta 0,40, senza rimbalzo): i cinque di
  `BottomSheetShell` e il pannello del movimento. Dietro di loro la pagina arretra
  come una card (7,5% più piccola, 14 più in basso, angoli a 28) e si scurisce in
  proporzione a quanto il foglio è salito.
- **Si trascinano dalla maniglia e dall'intestazione**, mai dal contenuto, che
  scorre. Si prendono in ogni momento, anche mentre salgono. Un colpo secco
  chiude, un ripensamento no; oltre la cima fanno resistenza.
- **Chiudendo, il pannello si smonta subito**, come prima: fuoco, pagina viva e
  cronologia tornano in quell'istante. Una sua copia esce al posto suo, con la
  molla di chi ha fretta (0,34).
- **Sul computer e nelle conferme si sfuma e basta**: un dialog centrato non
  viene da nessun bordo. Con il movimento ridotto sfumano anche i fogli del
  telefono, e la pagina non arretra.
- **Il meccanismo**: `components/UI/sheet-motion.ts` (senza React),
  `useSheetMotion.ts` (il gancio dei pannelli), `SheetLayer.tsx` (lo strato), e le
  funzioni pure del gesto in `lib/sheet-gesture.ts`, con i loro test.

### Scelte fatte scrivendo

- **Lo strato dei pannelli.** Un pannello si scrive dentro la pagina che lo apre,
  ma a schermo vive in `[data-sheet-layer]`, accanto al contenuto (`InSheetLayer`,
  un portale). Il contenuto che arretra ha un `transform`, e un `transform` su un
  antenato sposta con sé ogni `fixed`: il pannello sarebbe arretrato con la
  pagina. Il portale porta il contesto di React, e gli eventi risalgono lungo i
  componenti come prima. Lo strato sta dentro ciò che il velo del PIN rende
  `inert`: un pannello aperto resta muto sotto il blocco.
- **Arretra ciò che è segnato `data-recede`**: il contenuto (`MainContentShell`) e
  la barra in basso, ognuno per sé. Mai un antenato comune, per la stessa ragione.
  Il margine della tacca è passato da `.app-scale` al contenuto, che ora è la
  card; dietro di lei si vede `--background-under`, un fondo più scuro nei due
  temi.
- **La card ha l'origine in cima a ciò che si vede**, non a metà della pagina, e
  un ritaglio (`clip-path` con il raggio) che la chiude al bordo dello schermo.
  Finché è arretrata la pagina non scorre: con il ritaglio fissato, scorrendo si
  porterebbe via la card. Tutto si scrive una volta all'apertura; durante il
  movimento cambia solo il `transform`.
- **La copia** si prende con `cloneNode` nella pulizia di un `useLayoutEffect`,
  quando il nodo è ancora nella pagina. Le si tolgono `id`, `role` e i rimandi
  `aria-*`, ed è `inert`, `aria-hidden` e intoccabile; porta con sé i valori dei
  campi e lo scorrimento. Entra in un microtask, e solo se il pannello vero non
  c'è più: in sviluppo React smonta e rimonta ogni componente, e una copia sopra
  il pannello rimontato sarebbe un doppione.
- **Riaprire mentre la copia esce la riprende**: il pannello nuovo parte dalla
  sua posizione, con la sua velocità, o dalla sua opacità. Solo una copia dello
  stesso tipo e dello stesso modo (`takeOver(kind, mode)`): una conferma non
  riprende un foglio.
- **Il rilascio** (`lib/sheet-gesture.ts`). Conta la velocità degli ultimi 80 ms,
  compreso il punto in cui il dito si è posato: un colpo rapido può arrivare come
  un solo evento. Dopo una pausa di 60 ms la velocità è zero. Il foglio si chiude
  se andrebbe a finire oltre il 42% dell'altezza (posizione più velocità per
  0,25 s) e non sta risalendo; altrimenti torna su con la velocità del dito.
- **L'intestazione la trova il guscio**: è la riga del contenuto che contiene il
  titolo. Vale per i cinque fogli e per il prossimo, senza che nessuno se ne
  ricordi. Le dà `touch-action: none`, per muovere il foglio invece di scorrere,
  e `user-select: none`. I comandi che stanno lì (la X, Indietro) restano tocchi.
- **Sul telefono il velo non sfoca più**: una sfocatura sotto un velo che cambia
  opacità si ricalcolerebbe a ogni fotogramma. Sul computer resta.
- **Il modo si decide all'apertura**: un iPad girato da verticale a orizzontale
  col foglio aperto tiene la pagina arretrata dietro il dialog centrato, fino
  alla chiusura. Non provato.
- **Un foglio sopra un altro oggi non c'è**: nessun pannello ne apre un secondo.
  Il caso è previsto (`claimPage`: la pagina ha una guida sola, e non arretra due
  volte), ma nessuna strada dell'app lo raggiunge, e nessuno scenario lo prova.
- **La misura su iPhone**, che la scheda chiedeva prima di scrivere il resto, non
  si è potuta fare da qui. Se la pagina che arretra perde fotogrammi con una
  lista lunga, si tolgono i due segni `data-recede`: il velo resta, e la pagina
  si scurisce soltanto. Allora cambia anche lo scenario «il foglio sale con la
  molla», che oggi pretende che la pagina arretri.

### Difetti trovati guardando

- **Il vetro perdeva la sfocatura mentre sfumava**, e la ritrovava di scatto
  all'ultimo fotogramma. Un'opacità sotto 1 su un antenato del vetro diventa la
  radice del suo `backdrop-filter` (la «backdrop root» della specifica): il
  vetro sfocava solo l'interno del pannello, cioè niente. Visto negli scatti, poi
  provato in Chromium su una pagina nuda. Ora sfumano gli strati, ognuno per sé
  (`data-sheet-fade`): il vetro, il contenuto e un'ombra che sta su uno strato
  suo, accanto al guscio e non su di lui. L'opacità del vetro stesso non lo stacca
  da ciò che ha dietro.
- **Chiuso a metà della dissolvenza d'ingresso, la copia ripartiva da opaca**:
  le dissolvenze si fermavano prima di leggere a che punto erano. Ora
  `exitSheet` legge e poi ferma.
- **Dalla code review, sette segnalazioni, tutte fondate**:
  - riaprire un foglio mentre usciva una conferma prendeva la copia della
    conferma, e la faceva sparire di colpo;
  - un foglio trattenuto dopo un colpo (un salvataggio in corso) ricordava la
    velocità del colpo, e la chiusura vera partiva con quello slancio;
  - un tocco annullato dal sistema poteva chiudere il foglio oltre il 42%, e
    perdere ciò che c'era scritto per una scelta che nessuno aveva fatto;
  - girando il telefono col foglio aperto (o con la tastiera di Android, che
    ridimensiona) la pagina si rimisurava già trasformata, e origine e ritaglio
    scivolavano del 7,5% dello scorrimento più 14. Ora si misura senza il suo
    arretramento (`untransformedTop`);
  - una copia che non trovava più dove stare lasciava la pagina arretrata;
  - il commento di `playwright.config.ts` descriveva male ciò che fa;
  - mancavano questa storia e le regole.

### Come è stato collaudato

- **Nove scenari** (`tests/e2e/foglio.spec.ts`), quindici test del gesto, e la
  suite intera: 96 su 96.
- **Controprove**, ognuna rossa per la ragione prevista: la ripresa della copia
  tolta, ogni tocco del contenuto preso come presa, la chiusura per sola
  posizione, la copia con `id` e ruoli, il movimento ridotto ignorato, gli strati
  che sfumano tolti, le dissolvenze fermate prima di leggerle, `user-select`
  tolto dall'intestazione, i segni `data-recede` tolti, la misura di prima.
- **Nell'app vera**, su una build di produzione con un account usa e getta, in
  Chromium, Firefox e WebKit: 35 controlli, tutti verdi; scatti nei due temi, sul
  telefono e sul computer.
- **Non provato su un iPhone vero**: la fluidità con una lista lunga, il
  trascinamento, la tastiera aperta mentre il pannello si chiude, «Riduci
  movimento», la sfocatura del vetro in Safari mentre sfuma.

### Trappole delle prove

- **Firefox e WebKit senza schermo non disegnano `backdrop-filter`**: lì la
  sfocatura non si vede né col difetto né senza. Si guarda in Chromium o sul
  telefono. Un'affermazione contraria, scritta durante il lavoro, era sbagliata.
- **La copia ha gli stessi testi del pannello** per tutta la sua uscita, che col
  movimento ridotto dura 130 ms: `getByText` la trova, `getByRole` no (è
  `aria-hidden`). Per questo la suite gira col movimento ridotto, e gli scenari
  del movimento lo tolgono.
- **`page.mouse` non sa fare un colpo secco**: sotto carico fra due eventi passano
  più di 60 ms, e il colpo diventa un ripensamento. I gesti si mandano con CDP
  (`Input.dispatchMouseEvent`), con il `timestamp` che Chromium usa per
  `event.timeStamp`.
- **Un trascinamento verticale non seleziona mai niente**: il foglio segue il
  dito, e il testo sotto si sposta con lui. La controprova di `user-select` era
  verde; serve un trascinamento in diagonale.
- **Chiudere e leggere vanno nello stesso `evaluate`**: fra due chiamate, sotto
  carico, la copia è già uscita.
  Lo stesso vale per aprire e fermare l'entrata (200 ms): col clic a parte,
  «chiuso a metà entrata» cadeva ogni tanto con l'opacità già a 1.
- **WebKit toglie il fuoco a un bottone cliccato col mouse**: per provare dove
  torna il fuoco, il pannello si apre col fuoco e Invio.
- **In WebKit lo stile calcolato può restare indietro rispetto a
  `currentTime`**: senza schermo disegna di rado. Riprendere dalla molla al
  tempo trascorso è giusto (il movimento resta continuo); il confronto si fa con
  il primo fotogramma della molla nuova, non con la posizione letta prima del
  clic, che misura anche i tempi di React.
- **«JWT issued at future» subito dopo aver acceso Docker**: l'orologio del
  container è avanti. Si riprova dopo qualche secondo.
- **Un rosso non spiegato**: «@desktop i separatori…» (`aspetto.spec.ts`) è
  caduto una volta in un giro della suite intera, senza che il messaggio fosse
  salvato. Non tocca i pannelli, e non si è ripetuto in altri tre giri interi né
  in sei ripetizioni con otto worker.
