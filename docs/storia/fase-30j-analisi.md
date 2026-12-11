# Fase 30j — Analisi sul modello approvato (#225)

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Cosa (2026-12-11)

L'ultima schermata della Fase 30 passata alla v2: `/analisi`. Le fonti:
`docs/design/schede/analisi.md`, il canvas «Seichi · Analisi (Fase 30)» nella
strada A delle tre scelte, e `docs/design/zen-glass-v2.md` (D12, D14, D23, D25,
D26). Nessuna migration.

- **Il flusso nel vetro**, colorato dal segno e con le sue parti sotto, come in
  home. Prima era neutro, e compariva senza dire da dove veniva.
- **Il confronto in denaro**, sempre neutro: «+ € 333,68 rispetto allo stesso
  periodo del mese scorso». La percentuale sul flusso inganna, perché il flusso
  passa per lo zero.
- **Entrate e uscite a colonne**, con una scala e la riga che dice quanto valgono.
  Prima erano due aree sfumate senza scala, col riquadro che copriva ciò che si
  guardava.
- **Le spese per categoria in righe** con l'importo e la parte (`ShareRow`, D23).
  Nella ciambella quanto si era speso in una categoria non c'era scritto.
- **Il periodo a chip**, attivo al tocco; lo scheletro, che non c'era; un errore
  che lascia titolo e chip.

Cambia cosa fa l'app, non solo come appare:

- **Ogni parte del flusso apre Movimenti** su quel tipo, quel periodo e quel
  conto. Movimenti sa filtrare «Quest'anno», e l'export con lui.
- **I «7 giorni» di Movimenti sono sette**, e finiscono oggi. Erano otto, aperti
  in avanti: un movimento datato la settimana prossima ci stava.

### Un numero, una funzione

- **`totaliDaRighe()`** (`lib/totals.ts`) al posto di `sommaUscite()`: entrate,
  spese, abbonamenti, uscite e flusso dalle righe, passando da `flussoDaTotali()`,
  che è quella della home.
- **`flussoDaTotali()` arrotonda al centesimo.** 300,30 − (100,10 + 200,20) fa
  −5,7e-14, e la home avrebbe scritto «− € 0,00» in rosso sotto un mese in pari.
- **`periodWindow()`** (`lib/transaction-utils.ts`) decide da quando a quando va un
  periodo, per la lista e per Analisi. Finché i due numeri non si toccavano
  nessuno si era accorto che non coincidevano.
- **`flowSummary()`** (`lib/analytics.ts`): cifra, confronto e colonne, una
  funzione pura con i numeri della scheda nei suoi test. Prima stava nella server
  action, senza prove.
- **`FlowFigure.tsx`**: segno, colore e parti del flusso sono gli stessi pezzi in
  home e in Analisi.

### Scelte fatte scrivendo

- **«Il tuo primo mese» vale per la persona**, quindi guarda tutti i conti e ogni
  tipo di movimento. Un conto aperto ieri si confronta con zero, che è vero
  (tavola 7). Detto anche per la settimana e l'anno: «+ € 900 rispetto all'anno
  scorso» a chi l'anno scorso non usava Seichi sarebbe falso.
- **«Tutto» arriva all'ultimo anno con un movimento**, anche il prossimo. La lista
  di Movimenti con «Tutto» non ha confini, e l'affitto di gennaio registrato a
  dicembre sarebbe stato nella lista e non nel numero che la apre.
- **«Anno» si apre sul mese in corso**, non su dicembre.
- **Dodici colonne su uno schermo stretto hanno nomi di una lettera** («N»), gli
  anni di due cifre («26»). Con un periodo solo non c'è niente da scegliere, e
  non c'è nessun comando.
- **I comandi del grafico sono bottoni veri** sotto a un disegno di Recharts
  `aria-hidden`: uno per periodo, con il nome e le due cifre.
- **Il report resta fuori dalla v2**, ma prende le colonne: senza comandi, con la
  legenda e senza animazione. La ciambella lì resta.

### Trovati guardando

- **Il vetro si divide sulla sua larghezza, non su quella della finestra.** A 1280
  la pagina passa a due colonne, e il vetro è più stretto che a 1024: «+ 2150,00»
  andava a capo e «Abbonamenti» arrivava sul bordo. È la prima container query del
  progetto.
- **«2,000» usciva tagliato a sinistra**: in Recharts `tickSize` conta anche senza
  il trattino. In italiano «2000» ci stava per un soffio.
- **«Entrate e usciteultimi sei mesi»**: fra il titolo di sezione e la sua nota
  c'era un margine e non uno spazio, e uno screen reader legava le due parole. Lo
  stesso nei budget di Movimenti.
- **`--bg-tab` lo usa la bolla del coach.** Tolto con la barra a segmenti,
  sarebbe sparito lo sfondo della bolla: né tipi né lint né test guardano una
  classe che non esiste più. L'ha detto una ricerca; resta il token.

### Trovati nella review

Tre revisori che non avevano scritto il codice: i numeri e i confini, il
comportamento nel browser, la scheda con i testi e i test. Nessun difetto grave.
Corretti:

- **Un conto e un periodo scelti uno subito dopo l'altro si annullavano.** Ognuno
  scriveva nell'indirizzo il valore dell'altro com'era sul server, quindi quello
  vecchio. Ora l'indirizzo lo scrive solo `AnalyticsFrame`, e il selettore del
  conto gli passa la scelta (`AccountNavigation`).
- **La stessa settimana aveva due nomi**, «ultimi 7 giorni» sulla pagina e «Ultima
  settimana» sul report: due funzioni, ora una (`periodLabel()`).
- **Il nome del periodo usava un secondo orologio**, e a cavallo del mese avrebbe
  scritto «dicembre» sopra i totali di novembre. Ora viene dall'istante dei numeri
  (`asOf`).

Visti e lasciati:

- con dodici colonne su uno schermo da 320 ogni colonna è larga circa 16, sotto i
  24 consigliati per il tocco; a 414 sono 24. La riga in cima dice quale si è presa;
- «Mostra tutte le categorie» sparisce una volta toccato, e il fuoco da tastiera con
  lui. È la forma approvata, la stessa dei budget in Movimenti;
- in Movimenti il filtro per le spese si chiama «Uscite», e nel glossario le uscite
  comprendono gli abbonamenti. C'era già, e ci si arriva anche dalla home.

### Collaudo

Tutto sul Supabase locale (Docker), niente sulla produzione.

- Le funzioni pure provate rompendole in venti punti. Due rotture erano passate
  inosservate, e il caso mancante era lo stesso: un movimento alla mezzanotte del
  primo del mese, che gli import scrivono davvero.
- `tests/e2e/analisi.spec.ts`, undici scenari, con le controprove eseguite su cinque
  build rotte apposta. Due non avevano morso:
  - **lo scheletro che torna cambiando periodo** dura un lampo, dopo la risposta, e
    il test guardava prima: ora si registra se compare;
  - **la formula del flusso** (`flusso.spec.ts`) è difesa due volte, nella somma e
    nei tipi che la query legge: una sola rotta non sposta il numero.
- `movimento.spec.ts` copre il + durante lo scheletro anche su `/analisi`, che fino
  a ieri arrivava intera.
- Scatti a 320, 360, 414, 768, 1024, 1280 e 1440, chiaro e scuro, e in inglese: i
  quattro periodi, un mese toccato, un conto solo, la settimana vuota, il primo
  mese, l'attesa, lo scheletro, l'errore, il report a schermo e in stampa.

Non visto: il telefono vero, e un report stampato su carta.
