# #168 — Analisi: quando si spende, e quanto più di prima

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Cosa (2027-01-01)

Analisi diceva quanto e dove si spende, non **quando**, né se in una categoria si spende
più di prima. Due aggiunte, sul mockup «Seichi · Analisi, calendario delle spese (#168)»
(https://claude.ai/artifact/LcZNf6pibzatFeZr8cB6JQ). Nessuna migration.

- **Il calendario del mese** (`SpendingCalendar`), sotto le categorie: ogni giorno è più
  intenso quanto più si è speso. In cima la riga che dice il giorno e la cifra.
- **Il confronto per categoria**, a destra sulla linea della percentuale, nel posto che la
  scheda della 30j gli aveva lasciato: «+ € 22,10», o «Come prima».

### Le scelte

- **Solo le spese, non le uscite**: la somma dei giorni, quella delle categorie e la parte
  «Spese» del vetro sono lo stesso numero. Gli abbonamenti hanno la loro riga sotto.
- **Il calendario c'è solo su «Mese».** Sulla settimana i giorni li ha già il grafico. Su
  «Anno» e «Tutto» un mese solo starebbe sotto un totale che non è il suo.
- **Il confronto è sullo stesso tratto del flusso** (`FlowSummary.compared`), non su uno
  ricalcolato dalle sole spese. Con lo stipendio già registrato al 27 il vetro arriva al
  27: due confronti nella stessa pagina direbbero «lo stesso periodo» di due periodi.
- **In denaro e neutro**, come il flusso (D25). Che cos'è la cifra lo dice una riga sotto
  il titolo, una volta. Al primo periodo e su «Tutto» non c'è né la riga né la cifra.
- **Una categoria sparita non ha una riga**: l'elenco dice dove vanno le spese di adesso.
  Le differenze quindi non sommano quella del totale, e la pagina non lo afferma.
- **Quattro gradini, sulla radice della parte** (`heatLevel()`). In proporzione diretta,
  con una spesa grossa nel mese ogni altro giorno cadeva nel primo.
- **I gradini sono token per tema** (`--heat-1`…`4`): in scuro l'accento è chiaro come il
  numero che ci sta sopra, e l'ultimo si ferma al 52% invece del 68. Contrasto nel caso
  peggiore: 4,75:1 in chiaro, 4,63:1 in scuro.
- **Una fermata di tastiera, non trentuno**: Tab arriva al giorno letto, le frecce passano
  agli altri, di lato un giorno e in verticale una settimana.

### Lasciati fuori

- **Il report stampabile**: la issue lo dava come facoltativo. I gradini sono sfondi, e gli
  sfondi non si stampano.
- **Toccare una categoria o un giorno per aprirne i movimenti**: Movimenti non sa ancora
  filtrare per categoria o per giorno dall'indirizzo.

### Collaudo

- Funzioni pure: i due confini del mese a Roma, il cambio dell'ora, il febbraio bisestile,
  il residuo di 100,10 + 200,20 − 300,30, il tratto che arriva al 27.
- Due scenari in `analisi.spec.ts`, con le controprove su build rotte apposta: gli
  abbonamenti nel calendario, il mese prima intero, il `tabIndex` tolto.
- 73 movimenti su tre mesi, letti a blocchi da 5 e da 500 nei quattro periodi: cifre
  identiche.
- Scatti a 320, 414 e 1440 nei due temi.

Gli scenari sono girati il 1° gennaio, quando «oggi» è anche il primo del mese e il tratto
di confronto è di un giorno solo. Gli altri giorni li coprono le funzioni pure.

Non visto: il telefono vero.

### La macchina

`npm test` dava 75 file rossi su 75, con `Cannot read properties of undefined (reading
'config')`: la cartella era aperta come `d:\`, e Vitest vuole la lettera maiuscola (`D:\`).
