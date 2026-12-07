# Fase 30d — il pannello del movimento sul modello approvato (#244)

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Cosa (2026-12-07)

La terza schermata della Fase 30 (#225) passata alla v2: il pannello con cui
si registra e si corregge un movimento. Le fonti: `docs/design/schede/pannello-movimento.md`,
il canvas «Seichi · Pannello del movimento (Fase 30)» (letto come artifact,
`project/Pannello.dc.html`) e `docs/design/zen-glass-v2.md`. Nessuna migration.

- **Il guscio**: dal basso sul telefono, alto quanto lo schermo meno la safe
  area in cima (almeno 36), raggio 28 in alto, la maniglia; sul computer un
  dialogo di 560, alto fino a 780. `surface-sheet`, opaco. La pagina sotto è
  velata come per gli altri fogli.
- **Il tipo** (scheda §3): sette righe in tre gruppi di pietra, «Nel flusso»,
  «Messi da parte», «Fra i tuoi conti», con l'icona al tratto nel colore del
  tipo e una frase. I gruppi stanno in `TYPE_GROUPS` (`lib/transaction-utils.ts`)
  con un test che li tiene allineati a `TRANSACTION_TYPES`: un ottavo tipo
  dimenticato lì sparirebbe dal pannello senza un errore. Controprova: tolto
  il trasferimento dai gruppi, il test cade.
- **«Uscita» diventa «Spesa», «Ricorrente» diventa «Abbonamento»** (scheda §3),
  in `t.transactionTypes`: anche la colonna «Tipo» dell'export e le
  destinazioni dell'import, che leggono lo stesso dizionario.
- **L'importo** (scheda §4): la cifra a 76, il simbolo a 36 in testo
  secondario, i centesimi a 44; i chip degli importi rapidi da 36 con 44 di
  bersaglio; il tastierino **senza fondi**, cifre a 28/400, tasti alti 64, il
  tocco detto da un fondo di pietra. Le misure minori sono token
  (`text-amount-symbol`, `-cents`, e le due del riepilogo), con la loro
  spaziatura fra le lettere.
- **I dettagli** (scheda §5): il riepilogo in cima (tipo e cifra a 56) è un
  bottone che riporta al tastierino; i campi sono `SelectField`, `Field` e il
  `DatePicker` nella forma `field`; «Ripeti» è una riga che è essa stessa
  l'interruttore (`role="switch"`), senza più l'etichetta «Ricorrenti» sopra;
  la frequenza è un selettore segmentato; le ricevute hanno la forma dei
  campi; «Modifica la ricorrenza» è un'azione di testo in fondo.
- **Il fondo** (`WizardFooter`) è nel flusso del pannello e non più `fixed`:
  il contenuto che scorre gli sta sopra, e le frasi che riguardano il bottone
  (salvataggio fallito, nessun conto, ricorrenza salvata a metà) gli stanno
  accanto. Prima erano in fondo al form, e andavano riportate in vista con
  `scrollIntoView`; resta solo per la ricevuta non allegata, che sta sotto la
  sua casella.
- **In modifica**: «Elimina» azione di testo nell'inchiostro aka a sinistra,
  «Salva modifiche» principale; la conferma nello stesso posto, «Annulla»
  secondario ed «Elimina movimento» pieno aka (`Button variant="danger"`,
  l'unico dell'app).

### [cambia cosa fa]: la modifica si apre sui dettagli

Toccare una riga apriva il pannello sul tastierino, e per correggere la
categoria (il caso più frequente) si attraversava l'importo (ricognizione
B6). Ora si apre sui dettagli; l'importo è a un tocco sul riepilogo, e
«Continua» o «indietro» riportano ai dettagli. In modifica i dettagli sono il
primo passo e non hanno la freccia indietro, come nel canvas.

**Un'eccezione trovata leggendo gli scenari**: un movimento il cui importo non
si può salvare così com'è (i centesimi riaperti in yen, #171). Sui dettagli
«Salva» sarebbe spento senza una ragione a schermo, e il riepilogo avrebbe
mostrato «¥ 0» (il valore letto di un testo non valido): un terzo numero,
falso. Quel movimento si apre sull'importo, che dice perché e come
correggerlo; il riepilogo, se ci si torna, mostra il testo com'è scritto.

### I pezzi nuovi o cambiati

- **`SelectField`** (`components/UI/`): il campo a scelta della v2, la forma
  di `Field` che apre la `ChoiceMenu` della 30c larga quanto il campo, con i
  tre stati della lettura (#150) come la variante `compact` di `Select`, che
  resta alle schermate non ancora passate. La tendina è `fixed` e vive nel
  contesto di impilamento del dialogo (`fixed z-50`), quindi gli sta sopra
  senza un livello suo. L'ancora è nello stato, non in un ref letto durante il
  render (`react-hooks/refs`).
- **`DatePicker`** prende `variant="field"`; `GoalSheet` e `RecurringSheet`
  restano sulla forma di prima. Il segno in fondo è «⌄» e non il «›» del
  canvas: il calendario si apre sotto il campo come una tendina (D17).
- **`FrequencySelector`** prende `variant="segmented"`, senza il colore del
  tipo: la scelta è un comando (v2 §6), e il colore lo porta già
  l'interruttore sopra.
- **`AttachmentPicker`**, usato solo qui, passa intero alla v2: caselle da 88,
  il comando prima delle miniature. La «×» ha ora 44 di bersaglio dentro la
  miniatura: con le miniature da 80 e 10 di spazio la #69 l'aveva lasciata a
  24 come residuo dichiarato.
- **`TextAction`** passa `aria-describedby`: «Modifica la ricorrenza» si legge
  con la sua frase, come prima.
- **`NotesCounter`** sulla scala (era a 11 px).

### Scostamenti dalla scheda e dal canvas, voluti

- **Gli importi rapidi sostituiscono, non sommano.** La scheda §4 dice
  «toccarne uno somma all'importo», senza segnarlo come un cambio: la scheda
  descrive l'app com'era, e l'app sostituiva per una scelta della #86
  (scritta nel codice: due modi di scrivere le cifre sullo stesso gesto si
  confonderebbero). Resta la scelta della #86; se si vuole la somma, è un
  [cambia cosa fa] da decidere.
- **Le frequenze dicono «Settimanale, Mensile, Annuale»**, non «Ogni
  settimana…» come la scheda: sono le voci di `t.frequencies`, condivise con
  le regole ricorrenti, e la scheda non le segna come un cambio.
- **Le etichette dei campi** sono quelle di `Field` (14 a 500,
  nell'inchiostro principale), non il testo secondario del canvas: la scheda
  chiede che tutte le etichette abbiano la stessa forma, e la forma è del
  pezzo.
- **L'interruttore** resta `SwitchVisual` (38×22), non il 52×32 del canvas: è
  il disegno condiviso con Impostazioni, e cambia con la 30f se cambia.
- **I tasti** hanno raggio 12 (`rounded-inner`), non 16: i raggi sono tre.
- **I tasti scrivono al `click`**, non più al `pointerdown`: un tasto deve
  funzionare anche da tastiera (`react.md`), e `touch-manipulation` toglie
  l'attesa del doppio tocco che era la ragione del `pointerdown`.

### Collaudo

Con `collauda-app`, su una build di produzione, prima su master e poi sul
branch, con un account di prova registrato ed eliminato dall'app (il login
risponde poi `invalid_credentials`):

- **Scatti prima e dopo**, telefono 414 e computer 1440, chiaro e scuro: il
  tipo, l'importo, i dettagli di una spesa nuova, la modifica e la sua
  conferma; sul telefono chiaro anche trasferimento, risparmio spostato su un
  conto e abbonamento con «Ripeti». Nessun errore di pagina.
- **Le scritture vere** dal pannello: una spesa salvata compare in Movimenti;
  riaperta, il pannello è sui dettagli, l'importo cambia dal riepilogo e la
  categoria dalla tendina; eliminata, sparisce. **Un verde da non credere**:
  il primo giro dava «modificato» con la riga a € 115,00, perché il controllo
  cercava «15,00» come sottostringa. Era lo script (quattro Backspace su
  «12,30», che ne vuole cinque), non l'app; rifatto con il confronto esatto.
- `lint`, `tsc`, `npm test` (600) e `audit:tokens` verdi; le classi nuove
  fuori dai colori (le altezze in `calc`, il fondo con la safe area, i token
  della cifra) cercate a mano nel CSS della build, perché il controllo B guarda
  solo i colori.

**Gli scenari e2e** seguono il pannello nuovo: `choose()` sceglie anche in
un `listbox`, «Ripeti» si cerca come `switch`, la modifica non passa più da
«Continua». Lo scenario dell'eliminazione segue il fondo nuovo, e uno nuovo
custodisce l'apertura sui dettagli con l'importo a un tocco (scrive coi tasti
a schermo, che passano da React, e non con la tastiera fisica, il cui
ascoltatore si attacca dopo il render). Non girati in locale (Docker
spento): li esegue la CI, dove sono caduti due volte per gli scenari, non
per l'app. Prima per sei segnaposto e un ordine dell'export rimasti alle
parole vecchie (migrazione a campione: la ricerca era stata fatta sui nomi
dei tipi, non sul segnaposto). Poi per una corsa nuova: il bottone ora dice
«Salvataggio…» mentre salva, e due scenari che aspettavano la sparizione di
«Salva movimento» leggevano il database prima della riga. Ora aspettano che
il pannello sia chiuso.

Non visti: lo stato «nessun conto», il salvataggio fallito e la ricevuta non
allegata nella forma nuova (le frasi sono le stesse, spostate nel fondo), la
tendina con decine di categorie, il telefono vero (la safe area in cima e in
fondo).
