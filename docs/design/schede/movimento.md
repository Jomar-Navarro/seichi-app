# Scheda — Il movimento

> Fase 29 (#71). Completa la §12 di `docs/design/zen-glass-v2.md`, che ha la
> precedenza su tutto ciò che qui non è detto. I rimandi «v2 §n» e «Dn» puntano
> a quel file.
> Il contenuto descritto è quello dell'app di oggi (2026-12-11). Le differenze
> volute sono segnate **[cambia]**, e quelle che cambiano cosa fa l'app, non
> solo come appare, **[cambia cosa fa]**.
> Dove le strade sono due, la scheda le chiama **A** e **B**; la A è la
> consigliata. Si provano nel prototipo «Seichi · Il movimento», che si tocca:
> un'animazione non si giudica da una tavola ferma.
> **In attesa delle scelte di Jomar.**

---

## 1. A cosa serve il movimento

La v2 ha già il principio: si muove solo ciò che risponde a un gesto, e i
numeri non si animano mai. Da lì, tre lavori e nessun altro:

1. **Rispondere al tocco**: il gesto è arrivato.
2. **Dire da dove viene** ciò che compare, e dove torna.
3. **Dire che cosa è cambiato** dopo un salvataggio.

Un movimento che non fa uno di questi tre lavori è decorazione, e non entra.
Vale anche la frequenza: Seichi si apre più volte al giorno, e un movimento
bello la prima volta pesa alla cinquantesima. Più il gesto è frequente, meno si
muove.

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

## 3. Le misure

Tre durate e due curve, in `globals.css`, e nessun altro valore:

| nome | durata | per |
|---|---|---|
| `--motion-tap` | 120 ms | la risposta al tocco: colore, fondo, pressione |
| `--motion-appear` | 160 ms | ciò che compare vicino al comando: una tendina |
| `--motion-sheet` | 280 ms | un pannello che entra; 200 per uscire |

- **Chi entra decelera** (`cubic-bezier(.22, 1, .36, 1)`), **chi esce accelera**
  (`cubic-bezier(.4, 0, 1, 1)`) e dura meno: ha già finito il suo lavoro.
- Il valore implicito di Tailwind (`--default-transition-duration`) diventa
  `--motion-tap`: le transizioni senza durata si allineano senza toccarle una
  per una.
- Si animano solo `transform`, `opacity` e i colori. La larghezza di
  `ProgressBar` resta l'eccezione: alta 4, non sposta niente attorno.
- **Nessun movimento ritarda un gesto**: mentre un pannello entra si può già
  toccare, e chiuderlo a metà corsa lo fa tornare da dove si trova.

## 4. Le scelte

### 4.1 Toccare una voce della barra in basso — [cambia]

- **A**: la voce toccata si accende subito; la pagina arriva quando arriva.
- **Oggi**: niente finché il server non risponde.

`aria-current` resta sulla pagina vera: cambia solo l'aspetto. Vale anche per la
barra laterale del computer. Se la navigazione fallisce o se ne tocca un'altra,
la voce accesa torna a essere quella giusta.

### 4.2 Un pannello si apre e si chiude — [cambia]

- **A**: sul telefono sale dal basso e ci torna, e il velo sfuma con lui.
- **B**: compare con una dissolvenza di 160 ms e un piccolo spostamento.

Sul computer, dove il pannello è centrato, sfuma soltanto in tutte e due le
strade: non viene da nessun bordo. Lo stesso per le conferme e, alla chiusura,
per il velo del PIN, che si dissolve quando il PIN è giusto.

### 4.3 Trascinare il pannello verso il basso — [cambia cosa fa]

- **A**: si chiude, trascinando la maniglia o l'intestazione. Mai il contenuto,
  che scorre. Oltre il 30% dell'altezza, o con un colpo veloce, si chiude;
  altrimenti torna su.
- **B**: non si trascina, e la maniglia si toglie.

Non contraddice D15 (nessun comando nascosto dietro un gesto): la X resta, e
la maniglia è il segno visibile del gesto. Trascinare chiude come la X e il
tocco sul velo, e perde le stesse cose che si perdono oggi con loro.

### 4.4 La riga appena salvata — [cambia]

- **A**: il fondo delle cose scelte (`--selected`) per un momento, poi sfuma in
  un secondo e mezzo.
- **Oggi**: compare fra le altre.

È il primo punto della #172, che si chiude qui. Vale nella lista che si sta
guardando, per un movimento nuovo e per uno corretto. Si accende **una volta
sola**: nel prototipo si riaccendeva tornando sulla pagina, perché il segno
restava attaccato alla riga.

### 4.5 Premere un bottone pieno — [cambia]

- **A**: rientra del 4%, e si schiarisce appena.
- **Oggi**: si schiarisce soltanto.

Solo `Button` e il «+». Le righe, i tasti e i chip si scuriscono come adesso; i
bottoni con la sola icona scendono tutti a 70, uno dei tre valori di oggi.

### 4.6 Le colonne di Analisi — [cambia]

- **A**: ferme all'apertura; 300 ms quando si cambia periodo.
- **B**: sempre ferme.

La regola, che vale anche per le barre: **una quantità disegnata si muove
quando cambia, mai quando arriva**, e la cifra accanto è già quella nuova.

### 4.7 Una tendina — [cambia]

- **A**: scende dal comando in 160 ms, e sparisce di colpo: si è già scelto.
- **Oggi**: compare di colpo.

### 4.8 I passi del nuovo movimento

- **A**: fermi, come oggi.
- **B**: scorrono di lato, avanti e indietro.

È il gesto più frequente dell'app, e il passo contiene la cifra che si sta
scrivendo.

## 5. Cosa resta fermo

- **Le cifre**: niente conteggi che salgono, niente dissolvenze fra due numeri.
  Anche l'occhio della home copre e scopre di colpo.
- **Il cambio di pagina.** React non anima le navigazioni che nascono da
  «indietro» (`popstate`), e su iOS il gesto dal bordo ha già la sua
  animazione. Una pagina che entra scorrendo ed esce di scatto è peggio di una
  ferma.
- **Lo scheletro che diventa pagina**: i numeri si leggono appena arrivano.
- **L'ensō che si disegna da solo**, in benvenuto o nello splash: il segno è già
  intero nello splash del sistema, e ridisegnarlo lo farebbe sparire e
  ricomparire.
- **Il report stampabile**: chi stampa subito troverebbe un grafico a metà
  (23b).
- **La lista dopo un'eliminazione**: si decide nella #164, con l'annulla.

## 6. Movimento ridotto

Si sfuma, non si sposta. Accanto a ogni definizione, come chiede la #153:

| cosa | con movimento ridotto |
|---|---|
| pannello, conferma, velo del PIN | dissolvenza, senza salire |
| tendina | dissolvenza, senza scendere |
| trascinare la maniglia | segue il dito: è il dito a muovere, non l'app |
| bottone pieno | si schiarisce, non rientra |
| colonne e barre | ferme |
| riga salvata, voce della barra | uguali: cambia un colore, non la posizione |

## 7. Con cosa si anima

**CSS, e nessuna dipendenza nuova.** Provato il 2026-12-11 in Chromium, Firefox
e WebKit, con React 19.3.1 e fuori dal repo:

- **`<ViewTransition>` di React non basta.** Scatta solo da una transizione di
  React. Non parte da un aggiornamento dello store Zustand, nemmeno dentro
  `startTransition`, e il pannello del movimento si apre da lì; non parte da
  «indietro», che chiude i pannelli (#86, #214). Resterebbe fermo proprio nei
  casi più comuni.
- **L'uscita la fa una copia.** Un elemento smontato non si può animare, e la
  regola del progetto è che i pannelli si montano e si smontano. Alla chiusura
  il pannello vero si smonta subito, come oggi, e con lui tornano il fuoco, lo
  sfondo vivo e la cronologia; una sua copia (`cloneNode`), `inert` e nascosta
  agli screen reader, esce e si cancella. Conserva il testo scritto e lo
  scorrimento, nei tre motori. Sta in un posto solo, il guscio dei pannelli, e
  copre ogni modo di chiudere: X, velo, Esc, indietro, salvataggio.
- Scartato: tenere montato il pannello finché non è uscito. Ogni chiamante che
  chiude dopo un salvataggio dovrebbe passare da una strada nuova, e fuoco,
  `inert` e cronologia arriverebbero in ritardo.

### Trappole da non pagare due volte

- **Un `transform` che resta** sul pannello sposta le tendine `fixed` che ha
  dentro (`ChoiceMenu`, `RowMenu`): finita l'entrata deve tornare `none`. Quindi
  niente `forwards` e niente `will-change: transform`.
- **La copia ha gli stessi testi e gli stessi `id`** del pannello: gli `id` si
  tolgono, e gli scenari end-to-end girano con movimento ridotto, salvo quelli
  del movimento.
- **La copia si prende in `useLayoutEffect`**, quando il nodo è ancora nella
  pagina, e si mostra solo se il pannello è davvero uscito: in sviluppo React
  smonta e rimonta ogni componente.
- **Lasciare dopo una pausa non è un colpo veloce**: la velocità del
  trascinamento si azzera se il dito è fermo da 80 ms. Nel prototipo il
  pannello si chiudeva a chi ci aveva ripensato.
- **La sfocatura dentro un elemento che sfuma** può sparire durante la
  dissolvenza e tornare di scatto alla fine: da guardare sulle tendine, nei tre
  motori.
- **Lo zoom degli schermi grandi** (`--app-zoom`, #261) moltiplica anche le
  posizioni lette da JavaScript: il trascinamento passa da `lib/app-zoom.ts`.

## 8. Le PR

Ognuna è un prodotto finito da sola, con la sua sotto-issue della #71.

1. **29a, la risposta al tocco**: le misure del §3, la voce della barra, i
   bottoni, le colonne e le barre.
2. **29b, ciò che compare**: pannelli, conferme, tendine, velo del PIN.
3. **29c, la maniglia**: trascinare per chiudere, o toglierla.
4. **29d, la riga appena salvata**, con il primo punto della #172.

## 9. Come si prova

- **Uno scenario per comportamento**, con la controprova su una build senza la
  correzione. La voce della barra si prova trattenendo la risposta del server.
- **Si misurano posizioni e stati, non scatti**: a metà corsa il pannello sta
  fra i due estremi, alla fine è a zero e senza `transform`.
- **Con movimento ridotto nessun elemento cambia posizione**, pannello per
  pannello.
- **Chiudere restituisce subito il fuoco e la pagina**, mentre la copia sta
  ancora uscendo.
- **Il report** resta completo se si stampa appena aperto.
- **Il telefono vero**: fluidità su iPhone, trascinamento, tastiera aperta
  mentre il pannello si chiude, «Riduci movimento» acceso.

## 10. Fuori da questa scheda

- L'annulla dopo un'eliminazione (#164) e la sua barra.
- Le scorciatoie da tastiera, l'altro punto aperto della #172.
- Vibrazione: su iOS una web app non può chiederla.
