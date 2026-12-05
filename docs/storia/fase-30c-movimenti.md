# Fase 30c — Movimenti sul modello approvato (#243)

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Cosa (2026-12-05)

La seconda schermata della Fase 30 (#225) passata alla v2: Movimenti, e con
lei la lista del dettaglio di un conto. Le fonti: `docs/design/schede/movimenti.md`,
il canvas «Seichi · Movimenti (Fase 30)» (letto come artifact,
`project/Main.dc.html` e `project/Computer.dc.html`) e `docs/design/zen-glass-v2.md`.
Nessuna migration.

- **Una lista sola** (D3). La riga e i giorni della home escono da
  `RecentTransaction` in `TransactionSheet`; `TransactionList` è quel foglio
  con attorno ciò che una lista lunga ha in più: lo scheletro nelle forme
  vere, i due vuoti, l'errore di lettura, «Carica altri». La usano Movimenti e
  `/conti/[id]`, che perde la sua etichetta e il suo bottone (#170).
- **La ricerca** è la casella della v2, con la «×» per svuotarla.
- **I filtri** (`MovimentiFilters`): sul telefono e fino a `xl:` chip della v2
  in una riga che scorre fino al bordo dello schermo, nell'ordine Periodo,
  Conto, Tipo, Categoria; un filtro diverso dal suo valore iniziale è un chip
  scelto. Da `xl:` una colonna fissa a destra, righe di un gruppo di pietra
  (**[cambia cosa fa]** della scheda).
- **Il budget in una forma sola** (`BudgetGroup`): un gruppo di pietra con una
  riga per budget e la barra della v2, a ogni larghezza.
- **Via** `Filterbar` e `BudgetCards`; `budgetColor()` e `budgetInk()`
  diventano `budgetTone()`.
- **«Nessuna transazione ancora»** diventa «Ancora nessun movimento» (D4, #251).

### Le tendine sono `fixed`: `ChoiceMenu`

La scheda chiedeva chip in una riga che scorre, e la vecchia barra non lo
faceva per una ragione scritta nel codice: `overflow-x-auto` ritaglia anche in
verticale, e le tendine erano `absolute` dentro la riga. Le due cose stanno
insieme solo se la tendina esce dal contenitore: `position: fixed`, con le
coordinate prese al tocco. È la soluzione che `RowMenu` aveva già per i gruppi
delle impostazioni, che ritagliano gli angoli.

`ChoiceMenu` è quel menu in un pezzo, usato dai chip e dalle righe della
colonna. Si chiude a ogni scorrimento **in cattura**: Movimenti scorre dentro
un contenitore (#86), e il suo scorrimento non arriva alla finestra, dove
`RowMenu` ascolta. `RowMenu` resta com'è: è di Impostazioni, e passa alla v2
con la 30f. Scritto nella v2 §8 come «Tendina».

### Decisioni prese leggendo, non nella scheda

- **Le uscite fisse del mese restano**, sotto la barra delle spese variabili.
  Scheda e canvas non le hanno, ma la scheda descriveva la pagina di allora e
  le ha perse: il tipo `BudgetOverview` dice perché esistono (un limite delle
  spese variabili che ignora in silenzio l'affitto è un numero sbagliato che
  sembra giusto).
- **La rotta resta `/transazioni`** (la #243 lo lasciava da decidere). Cambia
  il nome a schermo, non l'indirizzo: la rotta è la destinazione delle
  notifiche già scritte (la mette il job notturno, `run_daily_jobs()`), dei
  segnalibri e degli scenari e2e, e rinominarla vuole una migration e i
  rinvii. Se si decide, è una PR a sé.
- **La destinazione di un risparmio** («→ Conto risparmio») la diceva solo la
  vecchia lista di Movimenti: ora è nella riga condivisa, quindi anche in
  home. Dopo la nota con « · », o da sola al posto del conto.
- **L'occhio della home non arriva a Movimenti** (`hideable` solo in home):
  la scelta è nello store, e coprirebbe le cifre di una pagina che non ha il
  comando per scoprirle.
- **«Su tutti i conti: il budget non appartiene a un conto.»**, la frase del
  canvas, al posto di quella vecchia.

### Scostamenti dal canvas, voluti

- **Il budget sul computer** ha la stessa riga del telefono (nome e cifre
  sopra, barra sotto), non quella del canvas (nome, barra, cifre): la scheda
  chiede «una forma sola, a ogni larghezza».
- **La cifra spesa a riposo** è nell'inchiostro principale, come nel canvas, e
  non in `--ink-kiri` come avrebbe detto il vecchio `budgetInk()`: accanto alla
  coda neutra, kiri la confondeva con lei.
- **La ricerca ha raggio 12** (`rounded-inner`), non 16: i raggi sono tre, e
  il campo è quello di `Field`.
- **Le righe della lista sul computer** hanno 20 di margine, non 24: `ListRow`
  è una, la stessa della home.
- **«Azzera filtri»** è l'azione di testo della v2, senza la sottolineatura
  del canvas.
- **Il conto e la categoria** restano nascosti quando non possono cambiare
  niente (un conto solo, nessuna categoria proponibile), come prima.
- **Le due colonne partono da `xl:`**, non da `lg:`: la regola degli split di
  pagina in `stili.md`. Fra 1024 e 1280 la pagina è quella del telefono, più
  larga.

### Un difetto trovato collegando

In Movimenti «Carica altri» metteva `loading` a vero, e `TransactionList`
rispondeva allo stesso stato con lo scheletro: per tutta la lettura della
pagina dopo, la prima spariva. Ora è `loadingMore`, separato. Il dettaglio di
un conto lo evitava già, passando `loading && transactions.length === 0`.

### La review

Fatta sul branch finito; cinque difetti, tutti corretti e riguardati
nell'app vera (dev server, account usa e getta, eliminato):

- **«Sforato di € 0».** Lo stato è `sforato` già al 100% (`budgetStatus`),
  e la coda della riga seguiva lo stato: un budget esattamente al limite
  diceva «sforato di € 0». Ora la coda guarda l'importo (`remaining < 0`);
  barra e inchiostro restano quelli dello stato. Controprova: con la
  condizione vecchia il controllo «Alimentari al limite dice "di € 220"»
  torna rosso.
- **La tendina richiusa appena aperta.** Si chiudeva a ogni evento di
  scorrimento, e un evento arriva al fotogramma dopo: uno scorrimento finito
  mentre si apriva (il fuoco portato in vista da tastiera) la richiudeva.
  Ora si chiude solo se il comando si è spostato. Visto riaprendo la tendina
  dopo un Tab, che falliva prima della correzione.
- **Tab restava nel menu.** Ogni voce era nel giro del Tab, quindi Tab
  passava alla voce dopo e il menu restava aperto. Le voci sono `tabIndex
  -1` (pattern listbox: si scorre con le frecce), e un fuoco che esce dal
  menu lo chiude. ⚠️ Solo un fuoco che va su un altro elemento: Safari non dà
  il fuoco a un bottone toccato, e un `relatedTarget` nullo chiuderebbe il
  menu prima del clic sulla voce.
- **«→ —»** per un risparmio spostato finché i conti non sono arrivati: ora
  la destinazione senza nome si tace, come faceva la vecchia lista.
- **I nomi accessibili**: le righe della colonna si leggevano «Periodo30
  giorni»; ora «Periodo: 30 giorni», come i chip. Lo scheletro dice
  «Caricamento…» ai lettori di schermo invece di essere solo nascosto.

Le due decisioni lasciate aperte sono prese: **la rotta resta
`/transazioni`** (un indirizzo che è già nei dati non si cambia senza
rinvii, e il guadagno è solo nel nome), e **le uscite fisse restano** sotto
le spese variabili.

### Il collaudo

Con `collauda-app`, su una build di produzione, prima su master e poi sul
branch, con un account di prova registrato ed eliminato dall'app (il login
risponde poi `invalid_credentials`):

- Movimenti a 414 e 1440, nei due temi; il vuoto dei filtri (7 giorni,
  Disinvestimenti), la ricerca «revolut», il dettaglio di Revolut, la home.
- La tendina del tipo da un chip, e quella del periodo dalla colonna; un
  filtro scelto («Uscite») cambia il chip e la lista.
- **L'errore di lettura** si è visto nel browser: le letture di Movimenti
  sono action del client, e una POST a 500 basta. La pietra con la frase e
  «Riprova».
- **I segni**: il trasferimento senza segno su tutti i conti, «+ € 100,00»
  nell'estratto di Revolut.
- Nessun errore di pagina; `lint`, `tsc`, `npm test` e `audit:tokens` verdi.
- **`budgetTone()`** ha il suo test, con la controprova: il confine dello
  sforato spostato a `> 1` lo fa cadere.

Non visti: lo scheletro (il caricamento è troppo breve per lo scatto), più di
tre budget e «Mostra tutti i budget», «Carica altri» (l'account di prova ha
meno di una pagina), la colonna `sticky` con una lista più lunga della
finestra. La suite e2e non è girata in locale (Docker spento): la esegue la CI.
