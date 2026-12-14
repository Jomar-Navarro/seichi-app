# Fase 29c — Il movimento nuovo (#281)

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Cosa (2026-12-14)

Il terzo pezzo della Fase 29 (#71): il pannello di un movimento, dal primo tasto
alla riga nella lista. Le fonti: `docs/design/schede/movimento.md` (§4.2
salvataggio, §4.5 importo, §5.1 e D27 le cifre, §7 movimento ridotto) e il
prototipo approvato. Nessuna migration, nessuna dipendenza nuova. È anche il primo
punto di #172.

- **L'importo si scrive cifra per cifra**: ogni carattere nuovo entra dal basso,
  quelli già scritti gli fanno posto scivolando (`components/UI/amount-motion.ts`).
  Lo zero che tiene il posto a importo vuoto compare senza entrare.
- **Fra un passo e l'altro** il contenuto esce da un lato ed entra dall'altro,
  l'importo vola dal tastierino al riepilogo (posizione e misura), e il bottone in
  fondo resta fermo: cambia solo la sua scritta (`step-motion.ts`).
- **Salva** (`SaveButton.tsx`): la scritta sfuma, un cerchio si disegna e gira
  finché il server non risponde; poi una spunta, 240 ms, e il pannello si chiude.
  Un errore riporta la scritta e lascia il pannello aperto.
- **La goccia**: la riga salvata, nuova o corretta, si posa con una macchia
  d'inchiostro che si allarga e sfuma, una volta sola; le righe sotto le fanno
  posto con un FLIP (`ink-motion.ts`, `useInkDrop.ts`, `lib/flip.ts`). In
  Movimenti, nella home e nel dettaglio di un obiettivo.
- **Le cifre girano** (D27): dopo un gesto il saldo (home e Conti) e il flusso
  della home cambiano facendo girare solo le cifre cambiate; un numero di altra
  lunghezza o di altro ambito si scambia intero; all'apertura di una pagina non
  si muove niente (`lib/digits.ts`, `digit-motion.ts`, `useRollingDigits.ts`).

Le quattro scelte prese con Jomar prima di cominciare:
1. girano solo il saldo (home e Conti) e il flusso della home;
2. con il movimento ridotto il cerchio di Salva continua a girare, più lento:
   è un'attesa, e un cerchio fermo sembrerebbe un'app bloccata;
3. la goccia anche su un movimento corretto;
4. le sezioni sotto la lista della home non si muovono.

### Scelte fatte scrivendo

- **Il segnale della goccia sta nello store** (`inkDrop {id, at}`,
  `notifyTransactionSaved(id)`), con una scadenza di 6 s (`INK_DROP_TTL_MS`,
  `lib/ink-drop.ts`): una lista che arriva dopo non deve far cadere una goccia
  di un minuto fa. La consuma la prima lista che la mostra.
- **La goccia cade solo su dati nuovi.** Il gancio guarda l'identità dell'array
  delle righe: gioca solo se è cambiato DOPO il salvataggio. Le liste lo
  ricostruivano a ogni render (`.map()`, il filtro della ricerca): ora è
  memoizzato, o la goccia cadeva sui dati di prima.
- **Il «prima» del FLIP si congela** mentre il pannello è aperto e finché una
  goccia aspetta: il render della chiusura lo sovrascriveva con le posizioni
  già nuove, e la lista non faceva posto.
- **Movimenti si ricarica in silenzio** dopo un salvataggio con gli stessi filtri
  (`shownFor`, `refreshing`): senza, lo scheletro sostituiva la lista e la
  goccia non aveva una riga su cui cadere.
- **`onWrite` prima della spunta**, non dopo: chiudendo il pannello durante i
  240 ms le liste restavano vecchie (#122). L'annuncio per lo screen reader
  parte anch'esso prima dell'attesa.
- **Le cifre girano su una copia muta** posata sopra il numero vero, che resta
  nel DOM con `opacity: 0`: lo screen reader legge sempre il numero intero, e il
  testo vero non cambia mai forma. `planDigits` lavora sui code point di
  `textContent`, così gli indici coincidono con ciò che si vede.
- **Il «prima» delle cifre si congela col pannello aperto.** Salvando dalla home
  la risposta dell'action porta già la pagina rivalidata: il saldo cambiava
  dietro il foglio ~160 ms dopo il tocco, quando il salvataggio non era ancora un
  gesto (`notifyTransactionSaved` arriva dopo la spunta), e non girava mai. Ora
  il giro parte alla chiusura, dove si vede.
- **`scope`**: un altro conto o un altro mese è un altro numero, non lo stesso
  che cambia. Si scambia intero anche entro i 6 s di un gesto.
- **Entrata e spostamento delle cifre usano proprietà diverse** (`transform` e
  `translate`): interrompere uno spostamento, scrivendo in fretta, non taglia
  un'entrata in corso. Lo scostamento si legge dallo stile calcolato prima di
  cancellare (regola 11 del movimento).
- **Il fondo del pannello si riconosce da un segno** (`data-step-footer`), non
  dall'essere l'ultimo nodo. `copyOf` di `sheet-motion.ts` è esportato e riusato
  per le copie dei passi e delle cifre: una copia sola, muta allo stesso modo.
- **Le curve** `EASE_OUT` ed `EASE_DRAW` stanno in `lib/motion.ts`.

Lasciati di proposito, dalla revisione: due giri delle cifre sovrapposti
ripartono dallo snapshot e non da metà giro (fra due salvataggi passa più di
mezzo secondo, non si raggiunge); la copia delle cifre è un fratello `absolute`
del numero (non entra nel layout); lo snapshot si clona a ogni commit (costo
trascurabile); chiudendo il pannello durante i 240 ms della spunta (Esc,
Indietro) la riga non riceve la goccia, perché la chiusura notifica senza id: i
dati sono giusti, manca solo il gesto.

### Difetti trovati

Dalle verifiche dell'orchestratore sui pezzi consegnati: `onWrite` dopo
l'attesa; la rotazione del cerchio applicata due volte (una classe `rotate`
sommata al `transform`); la goccia su dati vecchi; il gancio che si iscriveva
allo store e giocava sui render della chiusura.

Dalla prima revisione indipendente (pezzo 4): l'identità di `filtered` nella
ricerca di Movimenti; il «prima» sovrascritto al render della chiusura; la
spunta che restava dopo un errore (`setIsDone(false)` nel `catch`).

Dalla seconda (pezzi 1, 2, 5): l'ambito mai passato a `planDigits`; un giro
finito che risultava ancora in corso; lo zero segnaposto che entrava; il fondo
cercato per posizione.

Dagli scenari e2e, scrivendoli: il volo dell'importo girava sulla copia del passo
che esce (nascosta con `visibility` ma con un box, e prima nel pannello), e il
riepilogo vero compariva fermo; il saldo che cambiava dietro il foglio (sopra).
Furono scritti `test.fail`, poi corretti.

Dalla suite completa, dopo le correzioni: `ricorrenti` e `valuta` rossi, due su
tre anche da soli. Un campo che sfuma entrando è un contesto di impilamento, e la
tendina `fixed` di «Categoria», aperta durante l'entrata, finiva sotto i campi
che seguono: il tocco sull'opzione cadeva sulla data e chiudeva la tendina. Una
sonda (`elementFromPoint` e la catena dei contesti, poi la cronologia di focus,
scroll e tendina) mostrò che dopo l'entrata tutto era giusto: un difetto di
tempi, che una persona veloce incontra quanto Playwright. Ora il primo tocco o
tasto nel pannello porta a termine le entrate.

### Come è stato collaudato

- **Vitest**: `lib/ink-drop.test.ts`, `lib/flip.test.ts`, `lib/digits.test.ts`.
  Il contratto di `planDigits` fu scritto prima del codice; la controprova trovò
  un buco nel contratto stesso: togliendo la regola della lunghezza non cadeva
  niente. Aggiunto «¥ 10 → ¥ 100», nei due versi.
- **E2e** (`tests/e2e/movimento-nuovo.spec.ts`, 16 scenari): cifre che entrano
  senza ricreare i nodi, volo dell'importo, bottone fermo, spunta solo dopo il
  server, ritorno dopo un errore, goccia su nuovo e corretto e una volta sola,
  FLIP, cifre cambiate e mai all'apertura, arrivo in home senza giro, screen
  reader, movimento ridotto in quattro punti. Ognuno reso rosso dalla sua
  mutazione; i due difetti rimessi in una build sola fecero cadere i quattro
  scenari previsti e nessun altro.

### Dopo il merge: la goccia diventa inchiostro (#290)

Provata sul telefono, la goccia non sembrava una goccia: Jomar vedeva «solo
l'highlight del movimento». Il codice riproduceva fedelmente il prototipo; era il
disegno a non reggere. Quattro ragioni: il colore era `--sel`, lo stesso della
riga toccata; con `EASE_OUT` il cerchio copriva la riga nei primi ~150 ms; il
bordo netto e il colore uniforme sono una forma, non una macchia; mancava il
momento della caduta.

Un prototipo con tre varianti affiancate («Seichi · La goccia»: A com'era, B
l'inchiostro morbido, C il tocco e la macchia), nei due temi e col movimento
ridotto. Jomar ha scelto la C. Ora la goccia prende il colore dell'icona della
riga (l'accento del tipo, letto dallo stile calcolato: nessuna prop nuova) e lo
diluisce con `color-mix`; un anello tocca l'icona, poi la macchia (due gradienti
radiali appena fuori centro) si apre con una `scale` e sfuma. Tutto in uno
strato ritagliato dentro la riga, tolto alla fine. Lo scenario e2e custodisce
il difetto: la macchia deve essere un gradiente senza colore di fondo, e la
controprova (un fondo pieno) lo fa cadere.

La revisione indipendente della PR (#291) ha trovato due difetti certi.
- I versamenti di un obiettivo non hanno icona: il «primo figlio» da cui si
  leggeva il colore era il titolo, e la macchia veniva del colore del testo.
  Ora `ListRow` segna la fonte (`data-ink-source`), l'icona o, dove manca,
  l'importo; uno scenario sul versamento lo custodisce.
- L'attesa «goccia sparita» degli scenari cercava ancora `.bg-selected`, ed
  era vera da subito: un verde che non aspettava niente (lezione 2).

E un caso plausibile chiuso insieme: una seconda goccia sulla stessa riga
entro tre secondi trovava la prima in testa ai figli. Ora la vecchia si toglie
prima, e lo strato va in coda alla riga.

Rimasto aperto, da provare sul telefono: la macchia è un cerchio grande quanto
la diagonale della riga diviso 0,6 (oltre 1000 px su un telefono), ritagliato
dalla riga. È composita (`transform` e `opacity`), ma su un iPhone la sua
texture è grande; se scatta, un'ellisse alta poco più della riga la riduce di
un ordine di grandezza, cambiando di poco la forma mentre cresce.

Nello stesso giro, lo scenario della spunta cadeva 2 volte su 8: la spunta
resta a schermo ~480 ms e un `expect` che interroga ogni 250-500 ms la
mancava. Ora la registra la pagina stessa con un `MutationObserver`.

### Il metodo

La 29c è la prima fase fatta con un orchestratore (Opus) che pianifica e
verifica, e agenti minori (Sonnet, Haiku) che eseguono. Bilancio: pezzi in
parallelo e contesto dell'orchestratore pulito; ma nessun pezzo arrivò pronto,
e i token totali non scesero (le partenze a freddo e le riletture costano). Da
qui i tipi di agente in `.claude/agents/` (`esecutore`, `revisore`,
`esploratore`, che compattano verso i 200k) e, dalla 29d, una consegna come
contratto: regole, scenari d'interruzione, e il piano dell'agente approvato
prima del codice. Un pezzo e i suoi test nello stesso agente: dividere per tipo
di lavoro fece ricostruire a due agenti la stessa comprensione del codice.

### Trappole delle prove

- **Una server action trattenuta**: le action sono POST alla pagina con
  l'header `next-action`; `page.route` le trattiene finché una Promise non si
  risolve. Così si vede il cerchio prima della risposta.
- **La risposta di un'action porta la pagina rivalidata**: un numero può
  cambiare prima di qualunque segnale scritto dopo l'`await`.
- **I tempi si leggono con una sonda su `getAnimations()`**, non con i
  fotogrammi; le copie si cercano per ruolo, perché sono `aria-hidden`.
- **Due mutazioni nella stessa build si possono mascherare**: togliendo insieme
  il FLIP e la goccia, nello scenario «nuovo» cadeva prima l'asserzione del FLIP.
- **Le controprove che mutano il codice usano `git checkout -- file`**: mentre
  girano, nessun altro deve modificare quei file, o la modifica sparisce.
