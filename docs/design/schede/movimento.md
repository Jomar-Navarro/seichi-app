# Scheda — Il movimento

> Fase 29 (#71). Completa la §12 di `docs/design/zen-glass-v2.md`, che ha la
> precedenza su tutto ciò che qui non è detto. I rimandi «v2 §n» e «Dn» puntano
> a quel file.
> Il contenuto descritto è quello dell'app di oggi (2026-12-11). Le differenze
> volute sono segnate **[cambia]**, e quelle che cambiano cosa fa l'app, non
> solo come appare, **[cambia cosa fa]**.
> Si prova nel prototipo «Seichi · Il movimento», che si tocca, anche dal
> telefono: un'animazione non si giudica da una tavola ferma.
> **Seconda stesura.** La prima era prudente, otto scelte fra «poco» e «niente»,
> e Jomar l'ha respinta: vuole un'esperienza premium. Questa è **approvata il
> 2026-12-11**, con le due scelte del §5 (D27 e D28 nella v2).

---

## 1. L'idea: carta, vetro, inchiostro

Zen Glass ha già tre materiali. Il movimento dice come si comportano, e non ne
aggiunge un quarto:

- **La carta** sta sotto. Arretra quando qualcosa le passa davanti, e fa posto
  quando arriva una riga.
- **Il vetro** ha un peso. Un foglio sale, si prende col dito, si lancia; la
  selezione della barra scivola come un ciottolo.
- **L'inchiostro** segna ciò che è successo. Una goccia si allarga sulla riga
  appena salvata, un ensō si disegna sull'obiettivo raggiunto.

Un'app sembra curata quando risponde al tocco nello stesso istante, quando
niente salta, e quando ogni cosa torna da dove è venuta. Non quando si muove di
più.

## 2. Com'è oggi

Ricognizione sul codice, 2026-12-11.

- **Una voce della barra in basso non risponde al tocco.** Non ha uno stato
  premuto, e non c'è `loading.tsx` né `useLinkStatus`: finché il server non
  risponde, sullo schermo non cambia niente. È il difetto più grave della
  lista, ed è un difetto di risposta, non di grazia.
- **Pannelli, conferme, tendine e velo del PIN** compaiono e spariscono di
  colpo.
- **La maniglia dei pannelli non si trascina.** È un disegno (`aria-hidden`)
  che promette un gesto inesistente.
- **I bottoni si schiariscono in tre modi**: opacità 60, 70 e 80. Sotto il
  dito, all'80% su un bottone scuro, non si vede.
- **Le colonne di Analisi crescono all'apertura** (400 ms, il valore di
  Recharts), cioè mentre si vuole leggerle.
- **Le durate non sono decise**: 150 ms dove non è scritto (il valore di
  Tailwind), 200 in Analisi, 500 nelle barre, 400 nella scossa del PIN.

Già a posto e da non toccare: gli aloni (D8), lo splash, gli scheletri, la
scossa del PIN, `scrollBehavior()`, le regole di movimento ridotto (#153).

## 3. Le regole

1. **Si muove solo ciò che risponde a un gesto** (v2 §12, confermata). Niente
   entra da solo all'apertura della pagina. Una sola eccezione, il cambio di città
   in un viaggio (D29, `viaggi-movimento.md`).
2. **Più il gesto è frequente, meno si muove.** Cambiare pagina si fa venti
   volte al giorno e dura un soffio; un obiettivo si raggiunge due volte l'anno
   e può prendersi un secondo.
3. **Tutto si interrompe.** Un movimento riparte da dove si trova, con la
   velocità che ha, e non fa aspettare nessun tocco.
4. **Ciò che si trascina segue il dito**, e al rilascio conta la velocità: un
   colpo secco basta, un ripensamento no. Oltre il bordo fa resistenza.
5. **Le cose nascono dal comando** che le ha chieste, e tornano lì.
6. **Chi esce ha fretta**: dura circa la metà di chi entra.
7. **Mai una curva che parte piano** (`ease-in`): il primo istante è quello in
   cui si aspetta una risposta. Vale anche per le uscite.
8. **Un movimento per contenitore**: la pagina entra insieme, non a cascata di
   dieci righe.
9. **Si animano `transform`, `opacity`, `clip-path`** e i colori. Larghezze,
   altezze e margini no: fanno ricalcolare la pagina a ogni fotogramma.

### Le misure

| cosa | come |
|---|---|
| risposta al tocco | 120 ms |
| tendina, cifra digitata | 200-240 ms; 130 per uscire |
| pagina, passo del pannello | 280-300 ms; 130 per uscire |
| riga che fa posto, viaggio verso il dettaglio | 420-440 ms; 360 al ritorno |
| pannello | molla, risposta 0,40, senza rimbalzo; 0,34 per uscire |
| ciottolo della barra | due molle: 0,27 il bordo davanti, 0,42 quello dietro |
| curva di chi entra e di chi esce | `cubic-bezier(.23, 1, .32, 1)` |
| curva di ciò che si disegna | `cubic-bezier(.65, 0, .35, 1)` |

La **molla** serve dove c'è un dito o dove il gesto si ripete in fretta: parte
dalla velocità di adesso, cosa che una durata fissa non sa fare. Altrove basta
una curva. Il valore implicito di Tailwind (`--default-transition-duration`)
diventa 120 ms: le transizioni senza durata si allineano senza toccarle una per
una.

## 4. I dieci momenti

### 4.1 Il foglio — [cambia cosa fa]

I pannelli a fondo schermo: movimento, conto, obiettivo, budget e gli altri che
usano `BottomSheetShell` e `TransactionModal`.

- Sale con la molla; la pagina dietro arretra (7,5% più piccola, 14 più in
  basso, angoli a 28) e si scurisce in proporzione a quanto il foglio è salito.
- **Si trascina** dalla maniglia e dall'intestazione, mai dal contenuto, che
  scorre. Si prende in ogni momento, anche mentre scende. Al rilascio conta dove
  andrebbe a finire: oltre il 42% dell'altezza si chiude, altrimenti torna su.
- Non contraddice D15: la X resta, e la maniglia è il segno visibile del gesto.
  Trascinare chiude come la X, e perde le stesse cose che si perdono oggi con
  lei.
- Un foglio sopra un altro (un elenco aperto dentro il pannello) sale allo stesso
  modo, ma la pagina è già arretrata e non arretra due volte. Oggi nessun
  pannello ne apre un secondo: il caso è previsto (`claimPage`), non raggiunto.
- Sul computer, dove il pannello è centrato, sfuma e basta: non viene da nessun
  bordo. Le conferme sfumano ovunque: sono centrate anche sul telefono.

### 4.2 Il salvataggio — [cambia]

La scritta del bottone si scioglie in un cerchio che gira finché il server
risponde, e il cerchio diventa una spunta. Il foglio scende, la lista fa posto,
la riga nuova si posa e una goccia d'inchiostro le si allarga sotto. Intanto
girano le cifre del saldo che cambiano (§5.1).

- La spunta compare **solo dopo la risposta**: prima sarebbe una bugia. Con un
  errore il bottone torna com'era e parla il messaggio, come oggi.
- La spunta resta 240 ms e poi il foglio si chiude: è l'unico punto in cui il
  movimento fa aspettare, ed è la conferma che i soldi sono stati scritti.
- La goccia compare **una volta sola**, sulla riga nuova o corretta, e se la
  riga è nella lista che si sta guardando. È il primo punto della #172, che si
  chiude qui.
- **La goccia è inchiostro, non selezione** (#290, scelta dal prototipo «Seichi ·
  La goccia», variante C): prima tocca l'icona, un anello che si apre e svanisce
  (900 ms); poi una macchia nel colore del tipo, molto diluita (22% al centro,
  trasparente a metà raggio), densa al centro e sfumata al bordo, appena
  irregolare, si apre rallentando (1,2 s) e sfuma (2,8 s). La prima versione era
  il grigio della riga toccata con un cerchio a bordo netto: sul telefono si
  leggeva come un'evidenziazione.

### 4.3 Dalla riga al dettaglio — [cambia]

Conti e obiettivi. La riga si apre nella sua pagina: il nome e la cifra fanno il
viaggio fino all'intestazione, il vetro della riga diventa quello della testata,
il resto compare dietro. Al ritorno rifanno la strada. Se si torna indietro a
metà, il movimento si inverte da dove si trova.

### 4.4 La barra in basso — [cambia]

La scelta scivola sotto le voci **appena si tocca**, prima che il server
risponda. `aria-current` resta sulla pagina vera: cambia solo l'aspetto. Se la
navigazione fallisce o se si tocca un'altra voce, la selezione va dove deve.
Vale anche per la barra laterale. Il periodo di Analisi nel prototipo è un
segmentato, nell'app una riga di chip di larghezze diverse: il fondo del chip
scelto scivola fino al chip toccato, con le due molle del ciottolo (scelta di
Jomar con la 29e, `ChipPebble`).

### 4.5 L'importo — [cambia]

Ogni cifra entra mentre si scrive, e quelle già scritte le fanno posto. Passando
al passo dopo, l'importo sale e si rimpicciolisce, e resta davanti agli occhi. Il
bottone in fondo non si muove mai, cambia la sua scritta: è il punto dove sta già
il pollice. Scrivendo in fretta non si perde nessun tasto.

### 4.6 Analisi — [cambia]

- Le colonne sono **ferme all'apertura**, e passano dall'altezza vecchia alla
  nuova quando si cambia periodo.
- Tenendo il dito sul grafico e scorrendo, la fascia lo segue; i valori sotto
  cambiano di colpo, perché si stanno leggendo.

### 4.7 Le tendine — [cambia]

`ChoiceMenu`, `RowMenu`, il conto, le notifiche: si aprono dal comando toccato,
crescendo del 10% mentre si mettono a fuoco, in 240 ms. Spariscono in 130.

### 4.8 Un obiettivo raggiunto — [cambia]

La barra arriva in fondo, e l'ensō si disegna in un secondo accanto alla cifra.
Poi **resta** sulla pagina dell'obiettivo, fermo, come un sigillo: si disegna
solo nel momento in cui il traguardo viene superato.

### 4.9 Lo sblocco — [cambia]

Ogni cifra riempie il suo punto. Con il PIN giusto il velo si scioglie e l'app
viene avanti. Il PIN sbagliato ha già la sua scossa.

### 4.10 Chiaro e scuro — [cambia]

Il tema nuovo si allarga dal comando che l'ha scelto, come inchiostro
sull'acqua. Dove il browser non lo sa fare, cambia di colpo come oggi.

### I bottoni

Quelli pieni e i chip rientrano del 3% sotto il dito; il «+» e quelli con la sola
icona, più piccoli, del 10. Le righe e i tasti si scuriscono come adesso.
L'opacità al tocco è una sola, 70, uno dei tre valori di oggi.

## 5. Le due scelte di Jomar

### 5.1 Le cifre possono girare? Sì (D27)

La v2 diceva «i numeri non si animano mai». La regola nuova è:

> Girano le cifre di un numero che è cambiato per un gesto dell'utente, ognuna
> dalla vecchia alla nuova. Mai un conteggio, mai all'apertura di una pagina.

Il motivo del divieto (#71, «un importo che sale contando rende illeggibile un
saldo») resta rispettato: si vede **quale** cifra è cambiata, e le altre stanno
ferme. Un numero **diverso** (il flusso di un altro periodo) o **più lungo** si
scambia intero: cifra per cifra, per un istante si legge un importo mai esistito.
Nel prototipo, passando da 12.677 a 1.973 si leggeva «2.677».

Scartata: cambiano di colpo, e parla solo la riga con la goccia.

### 5.2 Che carattere hanno i pannelli? Calmo (D28)

Arrivano e si fermano, senza rimbalzo. Scartato «vivo»: passano di poco la
posizione e tornano.

## 6. Cosa resta fermo

- **Le cifre all'apertura**, sempre, e l'occhio della home, che copre e scopre
  di colpo.
- **Il cambio di pagina non scorre di lato.** Il contenuto nuovo prende corpo in
  300 ms, il titolo c'è da subito. Su iOS il gesto dal bordo ha già la sua
  animazione, e due insieme si sommano.
- **Lo scheletro che diventa pagina**: i numeri si leggono appena arrivano.
- **L'ensō dello splash e del benvenuto**: è già intero nello splash del
  sistema, e ridisegnarlo lo farebbe sparire e ricomparire.
- **Il report stampabile**: chi stampa subito troverebbe un grafico a metà
  (23b).
- **La lista dopo un'eliminazione**: si decide nella #164, con l'annulla.

## 7. Movimento ridotto

Si sfuma, non si sposta. Accanto a ogni definizione, come chiede la #153:

| cosa | con movimento ridotto |
|---|---|
| foglio, conferma, tendina, dettaglio, sblocco | dissolvenza, e la pagina non arretra |
| trascinare la maniglia | segue il dito: è il dito a muovere, non l'app |
| barra, periodo, fascia di Analisi | la selezione passa di colpo |
| cifre, colonne, barre | di colpo |
| bottone pieno | si schiarisce, non rientra |
| goccia sulla riga | la macchia compare intera e sfuma: niente tocco, non si allarga |
| obiettivo raggiunto | l'ensō compare, non si disegna |
| tema | di colpo |

## 8. Con cosa si anima

**Nessuna dipendenza nuova.** Ciò che serve di una libreria come Motion è la
molla, e la sua soluzione esatta sta in una trentina di righe: una funzione pura
in `lib/`, con i suoi test. Per il resto bastano il CSS e `element.animate()`,
che girano fuori dal filo principale. Il prototipo è fatto così.

Provato il 2026-12-11 in Chromium, Firefox e WebKit, con React 19.3.1:

- **`<ViewTransition>` di React non basta.** Scatta solo da una transizione di
  React: non da un aggiornamento dello store Zustand, e il pannello del movimento
  si apre da lì; non da «indietro», che chiude i pannelli (#86, #214), come dice
  anche la guida di Next installata («Browser history navigation»). E non si
  interrompe a metà. Resta adatta al solo tema (§4.10), con l'API del browser.
- **L'uscita la fa una copia.** Un elemento smontato non si può animare, e la
  regola del progetto è che i pannelli si montano e si smontano. Alla chiusura il
  pannello vero si smonta subito, come oggi, e con lui tornano il fuoco, lo
  sfondo vivo e la cronologia; una sua copia (`cloneNode`), `inert` e nascosta
  agli screen reader, esce e si cancella. Sta in un posto solo, il guscio dei
  pannelli, e copre ogni modo di chiudere: X, velo, Esc, indietro, salvataggio.
- **Il viaggio verso il dettaglio** non aspetta la navigazione: la riga toccata
  lascia in una memoria di modulo la sua posizione, il nome e la cifra; lo
  scheletro della pagina nuova (`loading.tsx`) li conosce già e parte da lì.
  Funziona anche tornando indietro. Quando il browser ha già animato il gesto
  (`hasUAVisualTransition`), non si aggiunge niente.

### Trappole da non pagare due volte

- **La pagina che arretra**: un `transform` su un antenato sposta tutto ciò che
  è `fixed` dentro di lui. Va sul contenuto, mai su un contenitore della barra in
  basso, e con l'origine in cima a ciò che si vede (al centro in orizzontale,
  come nel prototipo), non della pagina. Un elemento arretrato si misura senza
  il suo `transform`, o girando il telefono ritaglio e origine scivolano. ⚠️ Da
  misurare su un iPhone con una lista lunga: la 29b non ha potuto farlo prima di
  scrivere il resto. Se perde fotogrammi, si tolgono i segni `data-recede` e la
  pagina si scurisce soltanto.
- **Un `transform` che resta** sul pannello sposta le tendine `fixed` che ha
  dentro: a fine corsa torna `none`. Niente `forwards`, niente `will-change`
  permanente.
- **Riaprire mentre esce** riprende dalla posizione della copia, non da capo, e
  solo da una copia dello stesso tipo: una conferma non riprende un foglio.
- **La copia ha gli stessi testi, gli stessi `id` e gli stessi ruoli** del
  pannello: `id`, ruoli e rimandi `aria-*` si tolgono, e gli scenari end-to-end
  girano con movimento ridotto, salvo quelli del movimento.
- **La copia si prende in `useLayoutEffect`**, quando il nodo è ancora nella
  pagina, e si mostra solo se il pannello è davvero uscito: in sviluppo React
  smonta e rimonta ogni componente.
- **Un colpo rapido può arrivare come un solo evento**: il punto di partenza del
  dito conta nella velocità. E dopo una pausa di 60 ms la velocità è zero, o il
  pannello si chiude a chi ci aveva ripensato. Un tocco annullato dal sistema
  non è un rilascio: il foglio torna su.
- **L'intestazione che si trascina non si seleziona**: il primo trascinamento
  selezionava il titolo, e il secondo, in WebKit, trascinava la selezione.
- **Una dissolvenza finisce all'opacità vera dell'elemento**, non a 1: un bottone
  disattivato entrava acceso e si spegneva di scatto.
- **La tendina si copre prima di finire di crescere** (opaca già a un quinto
  della corsa), o i testi dietro si leggono in mezzo ai suoi.
- **La spunta ha bisogno di tempo per essere vista**: chiudendo alla risposta non
  compariva affatto.
- **La sfocatura dentro un elemento che sfuma** sparisce durante la dissolvenza
  e torna di scatto: è successo ai pannelli (29b). Sfumano gli strati, mai un
  antenato del vetro. Da guardare sulle tendine in Chromium e sul telefono:
  Firefox e WebKit senza schermo non disegnano la sfocatura.
- **Una dissolvenza si legge prima di fermarla**: chiuso a metà ingresso, il
  pannello usciva da opaco.
- **Lo zoom degli schermi grandi** (`--app-zoom`, #261) moltiplica anche le
  posizioni lette da JavaScript: passano da `lib/app-zoom.ts`.
- **Uno screen reader legge il numero intero**, non le cifre che girano: quelle
  sono `aria-hidden`, e accanto c'è l'importo vero.

## 9. Le PR

Ognuna è un prodotto finito da sola, con la sua sotto-issue della #71.

1. **29a, la risposta al tocco** (#279): misure e molla, la barra, i bottoni,
   l'ingresso della pagina.
2. **29b, il foglio** (#280): pannelli e conferme, il trascinamento, la pagina che
   arretra; la misura su iPhone la fa Jomar sul telefono.
3. **29c, il movimento nuovo** (#281): importo, passi, salvataggio, riga con la goccia,
   cifre; chiude il primo punto della #172.
4. **29d, dalla riga al dettaglio** (#282): conti e obiettivi, con i loro scheletri.
5. **29e, le tendine e Analisi** (#283).
6. **29f, i momenti rari** (#284): obiettivo raggiunto, sblocco, tema.

## 10. Come si prova

- **Uno scenario per comportamento**, con la controprova su una build senza la
  correzione. La voce della barra si prova trattenendo la risposta del server.
- **Si misurano posizioni e stati, non scatti**: a metà corsa il pannello sta fra
  i due estremi, alla fine è a zero e senza `transform`.
- **Interrompere tutto**: riaprire mentre chiude, cinque tocchi di fila, tornare
  indietro a metà viaggio. Fra un fotogramma e il successivo
  nessun salto.
- **Ogni importo che compare è vero**: durante un cambio di periodo si leggono
  solo il numero vecchio e il nuovo.
- **Con movimento ridotto nessun elemento cambia posizione.**
- **Chiudere restituisce subito il fuoco e la pagina**, mentre la copia esce.
- **Il report** resta completo se si stampa appena aperto.
- **Il telefono vero**: fluidità su iPhone, trascinamento, tastiera aperta mentre
  il pannello si chiude, «Riduci movimento» acceso.

Del prototipo sono passate queste prove nei tre motori, e 60 fotogrammi al
secondo in Chromium con la CPU rallentata quattro volte. **Il prototipo non è
l'app**: lì i dati sono pochi e il server è finto.

## 11. Da dove vengono queste regole

Nove guide sul movimento, di sole istruzioni e senza codice da eseguire, lette
per intero prima di usarle: otto di Emil Kowalski (`emilkowalski/skills`, MIT) e
`react-view-transitions` di Vercel (`vercel-labs/agent-skills`, MIT). Stanno sul
computer di Jomar, non nel repo. Dove una guida e la v2 non sono d'accordo,
decide la v2.

## 12. Fuori da questa scheda

- Le tappe, la mappa e il 3D dei viaggi: `viaggi-movimento.md`.
- L'annulla dopo un'eliminazione (#164) e la sua barra.
- Le scorciatoie da tastiera, l'altro punto della #172: `zen-glass-v2.md` §10.
- Vibrazione: su iOS una web app non può chiederla.
