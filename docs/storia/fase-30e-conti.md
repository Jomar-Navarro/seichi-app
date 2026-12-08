# Fase 30e — Conti sul modello approvato (#245)

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Cosa (2026-12-08)

La quarta schermata della Fase 30 (#225) passata alla v2: `/conti`, il
dettaglio di un conto e il pannello del conto. Le fonti: `docs/design/schede/conti.md`,
il canvas «Seichi · Conti (Fase 30)» (letto come artifact,
`project/Main.dc.html`) e `docs/design/zen-glass-v2.md`. Nessuna migration.

- **`/conti`**: l'intestazione con l'azione di testo «+ Nuovo conto», una volta
  sola a ogni larghezza; il vetro con «Saldo · N conti attivi» e la
  spiegazione dietro il tocco (D5), la stessa frase della home; i conti in un
  gruppo di pietra, una riga sola con l'icona del tipo nel colore del conto
  (D16) e il saldo neutro; gli archiviati in una sezione loro, «Archiviati»
  con la frase sotto e «Riattiva» sotto il saldo, a piena opacità.
- **Il conto**: «Modifica» nell'intestazione, il vetro con «Saldo», la cifra
  e «Saldo iniziale …» in una riga; per un archiviato, «Archiviato: fuori dal
  saldo.» e «Riattiva» in fondo al vetro. Sotto, la lista di Movimenti.
- **Il pannello**: `Field` per nome e saldo iniziale, chip con l'icona per il
  tipo (`ChipRow` a radio), l'anello attorno alla pastiglia del colore, «Salva
  conto» principale; sotto, «Archivia il conto» ed «Elimina il conto» come
  `CommandRow` in un gruppo di pietra, rossa solo la seconda (vedi «Il giro
  sul pannello»). Le frasi senza trattino lungo (v2 §11).
- **Sul computer** una colonna di lettura da 640 (`lg:max-w-160`), per le due
  pagine: via le due colonne da `xl:` (scheda §6).
- **Gli stati**: lo scheletro in un `Suspense` della pagina, l'errore di
  lettura con `LoadError` e «Riprova» sotto il titolo, il vuoto del conto con
  la sua frase e «Nuovo movimento».

### [cambia cosa fa]: lo swipe esce (D15)

Via la metà di `AccountsPageClient`: il vassoio, la traslazione, la cattura
del puntatore, il velo a tutto schermo, la guardia contro i due vassoi aperti
e il gemello al passaggio del mouse. Modifica e Archivia stanno nel conto;
si perde la scorciatoia di due tocchi per archiviare, prezzo accettato da
Jomar sul mockup. Lo scenario e2e nuovo custodisce il percorso che ne prende
il posto: la riga apre il conto, «Modifica», «Archivia il conto», e
«Riattiva» dal vetro del conto archiviato (l'altro [cambia cosa fa]).

### Un numero, una funzione

Il saldo dei conti attivi si sommava in **tre** posti, ognuno col suo
`reduce`: la home, `/conti` e il selettore del conto in home. Ora tutti e tre
passano da `saldoContiAttivi()` (`lib/totals.ts`), arrotondata al centesimo.
L'etichetta che si tocca e la cifra del vetro escono da `HomeHero` in
`components/UI/HeroFigure.tsx` (`ExplainLabel`, `HeroAmount`), così home e
Conti mostrano lo stesso numero nella stessa forma.

### Trovati nel collaudo

- **Il segno in due forme nella stessa pagina.** Il vetro scriveva «− €
  12,40», la riga «€ -12,40»: `formatMoney` da solo lascia il trattino di
  `Intl` dopo il simbolo. `formatBalance()` (`lib/transaction-utils.ts`)
  mette il «−» tipografico davanti, come ogni altro importo; lo usano la
  lista, il saldo iniziale e il selettore della home. Test con controprova.
- **Un conto archiviato e vuoto offriva «Nuovo movimento»**: il comando parte
  dal conto guardato, ma un archiviato non riceve movimenti e il + ripiegava
  sul primo attivo. `TransactionList` prende `canAdd`.

### Decisioni prese scrivendo, non nella scheda

- **«Archivia il conto» mentre i conti non sono arrivati.** Dal dettaglio,
  sapere se è l'ultimo conto attivo vuole la lettura dei conti. Prima di
  averla il pannello offre il comando (`canArchive` è `undefined`), e se è
  l'ultimo il server lo rifiuta con la stessa frase: la frase «questo è il tuo
  unico conto attivo» mostrata per mezzo secondo a chi ne ha tre sarebbe
  falsa.
- **Lo scheletro in un `Suspense`, non in `loading.tsx`**: varrebbe anche per
  `/conti/[id]`, segmento figlio, che si aprirebbe sullo scheletro della lista.
- **`BottomSheetShell` prende `material="v2"`**, il materiale del pannello
  della 30d: gli altri quattro fogli (categoria, obiettivo, ricorrente, coach)
  restano sul vetro di prima finché le loro schermate non passano.
- **`ListRow` si scurisce al passaggio del mouse** (scheda §6, «come ogni riga
  toccabile»): vale anche per home e Movimenti.

### Scostamenti dal canvas, voluti

- **Il ± sta dentro la casella del saldo iniziale**, a sinistra del simbolo,
  non in una casella a parte: il campo è `Field`, uno, e due caselle
  vorrebbero due etichette. Premuto prende il fondo della scelta.
- **Le etichette dei campi** sono quelle di `Field` (14 a 500,
  nell'inchiostro principale), non il testo secondario del canvas: come nella
  30d.
- **«Riattiva» senza sottolineatura**: l'azione di testo della v2, come
  «Azzera filtri» nella 30c.
- **Il pannello sul computer è largo 560**, come quello del movimento.

### Il giro sul pannello, dopo gli scatti di Jomar

Il primo pannello metteva «Archivia il conto» ed «Elimina il conto» come
azioni di testo sotto «Salva conto», come nel canvas. Jomar, guardandolo in
scuro sul computer, ha visto tre cose:

- **Non sembravano comandi.** Due righe di testo nudo in fondo a un modulo si
  leggono come una nota. Ora sono due `CommandRow` in uno `StoneGroup`, con
  l'icona (`Archive`, `Trash2`) e la frase che dice cosa succede: «Esce dal
  saldo. Si riattiva quando vuoi.», «Non ha movimenti. Non si annulla.».
- **Non si capiva se si poteva archiviare.** Sull'ultimo conto attivo la
  riga resta, spenta, con il motivo al posto della frase: «È il tuo unico
  conto attivo.» Prima il motivo arrivava solo dopo il tocco.
- **La conferma era ambigua**: il primo tocco cambiava il testo in
  «Conferma archiviazione», a fianco di «Salva conto». Ora la conferma
  prende il posto di «Salva conto» e delle righe: la domanda col nome del
  conto, la frase, «Annulla» e il pieno «Archivia il conto» (o «Elimina il
  conto», rosso pieno). Un pannello ha un solo bottone principale alla volta.
- **In `/conti` un utente nuovo non sapeva che un conto si archivia**: con lo
  swipe era sparita l'unica traccia nella lista. Sotto i conti c'è ora una
  riga: «Tocca un conto per vederne i movimenti, modificarlo o archiviarlo.»

Lì la code review del branch (chiesta da Jomar, non fatta al primo giro) ha
trovato i gestori di archiviazione ed eliminazione senza `catch`: un guasto
di rete lasciava il pannello in attesa per sempre. Ora registrano con
`logClientError` e mostrano la frase del dizionario. Il secondo giro di
review ha tolto `TextAction tone="danger"`, rimasta senza chiamanti, e
`aria-controls` di `ExplainLabel` che puntava a una nota chiusa, quindi a un
id inesistente (veniva dalla home).

Scostamento dal canvas voluto: le azioni del pannello non sono testo.

### Collaudo

Con `collauda-app`, su build di produzione, prima su master e poi sul branch,
con un account di prova registrato ed eliminato dall'app (il login risponde
poi `invalid_credentials`):

- **Scatti prima e dopo**: `/conti` e il conto a 414 e 1440, chiaro e scuro;
  il pannello «Modifica conto» e «Nuovo conto» in chiaro. Nessun errore di
  pagina.
- **Il percorso che scrive**: un conto nuovo dal pannello (Contanti, viola,
  −12,40 col ±), il suo dettaglio vuoto, «Elimina il conto» offerto a zero
  movimenti e la sua conferma, «Archivia il conto» dal dettaglio, la sezione
  Archiviati con il saldo che non lo conta, «Riattiva» dalla lista (il saldo
  scende di 12,40, tre conti attivi), l'eliminazione e il ritorno a `/conti`.
- **I numeri**: saldo della home, del vetro di `/conti` e somma delle righe
  uguali (€ 8924,56). Due KO del primo giro erano dello script, che leggeva
  il testo del vetro intero e incollava la cifra di «2 conti attivi» al saldo;
  diagnosticati prima di crederci, e rifatti leggendo dopo «€».
- `lint`, `tsc`, `npm test` (603), `audit:tokens` verdi; le classi nuove fuori
  dai colori cercate a mano nel CSS della build.

Secondo giro, sul pannello rivisto, con un altro account di prova: a 414 in
chiaro e a 1440 in scuro il pannello a riposo, la conferma di archiviazione,
«Annulla» che torna al pannello senza scrivere; a 414 un conto nuovo vuoto
con le due righe, la conferma rossa e l'eliminazione. Nessun errore di pagina.

Non visti: lo scheletro (la lettura è troppo breve per lo scatto), l'errore di
lettura di `/conti` (è una lettura del server, che dal browser non si guasta),
il conto non trovato, il telefono vero. La suite e2e non è girata in locale
(Docker spento): la esegue la CI.
