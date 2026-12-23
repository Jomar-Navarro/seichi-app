# Viaggi, quanto posso ancora spendere — #312

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva

La #312 doveva aggiungere alla pagina del viaggio un selettore «Spese / Budget / Tappe» e un
piano di voci. Jomar, usando la funzione in produzione, l'ha fermata prima: «lo trovo molto
confuso e complesso». Per segnare una spesa bisognava aver creato dei conti, collegarli e
scegliere da quale pagare; e la pagina rispondeva a «chi deve quanto a chi», non alla domanda
di chi è in viaggio: **quanto posso ancora spendere**.

Il pezzo è diventato la pagina intera, rifatta dal lato di chi viaggia.

### Le decisioni

- **Una pagina sola, senza selettore.** In alto quanto resta e quanto al giorno; sotto i
  contanti e il gruppo, una riga l'uno; poi le spese col grafico.
- **I conti non si scelgono: «Carta» o «Contanti».** Il conto lo propone Seichi (l'ultimo
  usato nel viaggio) e resta scritto sotto, con «Cambia», perché i soldi escono davvero da
  lì. Il conto «Contanti» nasce da solo la prima volta che serve. «Da quale conto paghi»
  sparisce anche dal viaggio nuovo.
- **Il budget è una cifra, facoltativa, solo mia.** Conta la mia parte di tutto, anche ciò
  che è pagato prima di partire o da un altro. I soldi anticipati per il gruppo non lo
  consumano: tornano.
- **Un limite per categoria è facoltativo**, in tutto o al giorno. Le «voci» del piano, le
  voci libere, «Non assegnato», «Fuori dal piano» e il trasferimento nel conto del viaggio
  della prima versione non ci sono: era un foglio di calcolo da compilare prima di partire.
- **Il gruppo sta in un pannello.** Serve quando si fanno i conti. Dentro, le righe vanno
  dalla spesa totale alla posizione, e «Per pareggiare» apre il rimborso.
- **Da soli il gruppo non esiste**: né riga, né «Chi ha pagato», né «Per chi».
- **Promemoria e regali**, chiesti da Jomar: si scrive e si preme Invio. Prima di partire
  stanno subito sotto il budget; in viaggio, sul telefono, in una pagina loro.
- **Sul computer il viaggio prende tutta la larghezza**, in due colonne. Accanto all'elenco
  (D21) la pagina restava stretta, e di viaggi in corso ce n'è quasi sempre uno.

### Come è fatto

- `20261126_budget_plans`: `budget_plans` e `budget_plan_rows`. Sono già le tabelle di
  Pianifica (#146): un piano è di un viaggio oppure di un mese. Il budget è l'unica riga
  `soldi`; un limite è una riga `voci`.
- `20261127_trip_tasks`: i promemoria. Si scrivono diretti, con la RLS: non toccano i soldi.
- Un viaggio chiuso si legge soltanto, anche per piani e promemoria (`guard_closed_trip()`).
- I calcoli sono in `lib/plan.ts`, funzioni pure. Lo speso è `trip_positions.owed`, lo stesso
  della pagina dei conti: niente si memorizza.
- **«Al giorno» conta oggi compreso** e si arrotonda per difetto, o la somma dei giorni
  supererebbe il budget. Prima di partire si divide per tutti i giorni; senza una data di
  ritorno la riga non c'è.

### Il mockup, due volte

Approvando la prima bozza Jomar aveva scritto «sì, però» con le tecniche di design giuste.
L'ho letto come un via e ho scritto il codice; lui aspettava le tavole aggiornate. Il codice
è stato poi riportato sulle otto tavole approvate, che cambiavano anche delle cose sbagliate:

- **Le barre delle categorie avevano due scale**: senza limite dicevano la parte del totale,
  con un limite quanto ne era andato. Due categorie con la stessa spesa avevano barre
  diverse. Ora la scala è una, in euro, e il limite è una tacca.
- **Il cerchio di una casella vuota** sul chiaro stava a 2,3:1 e non si vedeva come comando.
  È cambiato in `CheckMark`, quindi in tutta l'app.
- La frase «la linea è quanto puoi spendere al giorno» è diventata la cifra accanto alla linea.

### Trovato dalla revisione

Sei casi, tutti corretti con il loro scenario:

- chi dava euro in contanti per averne altri non poteva più segnarlo, né correggere un cambio
  già scritto così: il pannello pretendeva due conti diversi;
- toccare «Contanti» e poi «Carta» correggendo una spesa la spostava sull'ultima carta usata;
- di più promemoria scritti in fila senza rete ne tornava uno solo;
- il grafico di un viaggio chiuso senza data di ritorno cresceva di una colonna al giorno;
- tolti tutti i compagni, una spesa a «importi diversi» non si salvava più, senza dire perché;
- salvato il viaggio ma non il budget, l'errore faceva credere perso anche il viaggio: rifarlo
  ne creava due.

### I ritocchi del giorno dopo

Guardando la pagina con dati veri:

- **Una categoria sola aveva la barra piena**, e sembrava un limite raggiunto. La più alta
  riempie sempre la scala: senza un'altra riga o un tetto con cui confrontarla, la barra non
  dice niente, quindi non c'è (`hasComparison()`). La prima correzione contava le righe: un limite
  al giorno senza data di ritorno non ha un totale, e bastava a riportare la barra piena.
- **«Siete pari: si può chiudere» prima di partire** era vero e inutile. «Chiudi il viaggio»
  compare dal giorno della partenza. Di conseguenza la frase che rifiuta di cambiare valuta
  («Chiudi prima il viaggio») mandava a un comando assente: ora dice da quando si può. Non
  dice di eliminarlo, che porterebbe via anche il volo già pagato. Un viaggio annullato con
  delle spese resta aperto fino alla partenza, o finché non se ne anticipa la data.

### Resta fuori

- Gli avvisi quando ci si avvicina a un limite: cambia solo il colore della barra.
- Le tappe (#319) e la mappa (#320), che hanno il loro mockup.
- Il piano del mese: le tabelle ci sono, la pagina è della #146.

### Collaudo

- `lib/plan.test.ts`: il caso di prova del modello (260,00 su 900,00), il giorno prima di
  partire, l'ultimo, oltre il budget, i viaggi lunghi raccolti in settimane.
- `supabase/tests/piani.test.sql` e `promemoria.test.sql`: vincoli, privilegi, viaggio chiuso.
- `tests/e2e/viaggi-budget.spec.ts`, e `viaggi.spec.ts` riscritto sulla pagina nuova. Le
  controprove sono elencate in testa ai due file, tutte viste rosse.
