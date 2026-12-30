# #146 — Pianifica: dividere le entrate del mese prima di spenderle

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

Il progetto, con le parole e le misure, è la scheda `docs/design/schede/pianifica.md`. Qui c'è ciò che si è deciso scrivendo
il codice, una PR alla volta.

## PR A (#362) — la pagina, l'elenco e il pannello

### Cosa è stato deciso, e perché

- **Il telefono per primo.** L'elenco col pannello funziona a ogni larghezza, quindi la prima PR è già un prodotto
  finito; la tabella da compilare arriva dopo, dove c'è posto.
- **Nessuna migration.** Le tabelle sono nate coi viaggi. Il piano di un mese si scrive sotto RLS, e ogni action parte
  da un piano trovato per `month`: quello di un viaggio ha le sue funzioni, e da qui non si tocca.
- **Il mese sta nell'indirizzo, e quando manca lo dice il browser.** Il server è in UTC: a mezzanotte del primo del mese
  mostrerebbe per un istante quello sbagliato. Fino ad allora c'è lo scheletro.
- **Gli id li sceglie il client, uno per apertura del pannello.** Se la risposta si perde e si ritocca «Aggiungi», la
  riga resta una. Quelli di una copia derivano dal piano d'arrivo e dalla riga d'origine: due schede che copiano lo
  stesso mese non lo raddoppiano, righe libere comprese.
- **Ogni elenco di percentuali chiude a 100 da solo**, col resto maggiore: la card, e le voci. Per questo la somma delle
  voci di un tipo può stare un punto sopra o sotto la parte di quel tipo nella card.

### Trappole

- **`formatMoney()` di suo arrotonda all'euro.** La prima stesura diceva «Ti resterebbero € 575» sotto una card coi
  centesimi. L'ha trovato uno scenario che cercava la cifra scritta, non una foto: con numeri tondi sembrava giusto.
- **La scheda e le tavole dicevano due cose diverse sul totale**, e la prima stesura seguiva la scheda. Vale ciò che è
  stato approvato guardandolo: la scheda ora dice lo stesso.
- **Una lettura sul server non si fa fallire dal browser**: `page.route()` non la vede. Lo scenario apre l'anno zero, che
  è un mese scritto bene e che Postgres rifiuta.

### Come si prova

- `lib/plan.test.ts`: i numeri della scheda, tre voci uguali (33, 33, 34), senza entrate, oltre le entrate, i centesimi.
- `tests/e2e/pianifica.spec.ts`: il primo piano dall'inizio alla fine, la copia da due schede, la risposta persa, la
  lettura fallita, le due porte. In testa c'è cosa togliere per vedere rosso ciascuno.

## PR B (#365) — la tabella, da 560 di contenuto

### Cosa è stato deciso, e perché

- **Due forme nello stesso documento, scelte dal CSS.** L'elenco e la tabella ci sono tutti e due, e il contenitore ne
  mostra uno. Misurare la larghezza in JavaScript avrebbe fatto vedere per un istante quella sbagliata. I campi ce li ha
  solo la tabella: l'elenco apre i pannelli.
- **Il risultato non aspetta il server.** Le righe che si vedono sono quelle come saranno (`useOptimistic`): se il
  salvataggio non riesce tornano da sole com'erano, con la frase sotto il nome.
- **Una frase per causa.** «È tornato l'importo di prima» sotto un nome non salvato sarebbe falsa: nome e tipo hanno la
  loro.
- **A riposo l'importo ha i centesimi, col fuoco è il numero da scrivere**, già selezionato: in colonna si confronta, nel
  campo si riscrive.
- **Una riga libera nasce solo nel browser**, e si salva la prima volta che ha un nome. Lasciata vuota sparisce.
- **Nelle entrate il cestino è largo quanto parte e cestino delle voci.** Così i due «Previsto» stanno in colonna, e
  «Conferma» ci sta senza coprire una cifra. Nelle voci copre la percentuale, che intanto si nasconde: mezza percentuale
  sotto una pastiglia sembra un guasto.

### Trappole

- ⚠️ **Una tendina `fixed` dentro un `@container` può posarsi sul contenitore**, dove il browser gli dà il contenimento di
  layout. In Chromium non si vede, e la tabella è pensata per l'iPad. Esce con `InSheetLayer`, lo strato dei pannelli.
- **Uscita dal documento, la tendina porta via anche il fuoco**: la riga senza nome si credeva lasciata, e spariva mentre
  si sceglieva il tipo.

### Come si prova

- `tests/e2e/pianifica-tabella.spec.ts`, coi casi sopra. La forma si prova alle due larghezze, mai tutte e due a vista.

## PR C (#368) — «Compila», «Limite attuale», «Usa come budget»

### Cosa è stato deciso, e perché

- **«Compila» aggiunge e basta.** Non riscrive e non toglie, nemmeno una riga che lui stesso aveva messo: è la lezione
  della #116. Una riga tolta a mano torna, se si compila di nuovo: «ciò che manca» si legge nel piano, non in una memoria.
- **Una categoria con budget e ricorrenti prende il budget**, che è il tetto di tutta la categoria. Il budget globale non
  entra: si sovrappone agli altri e conterebbe due volte.
- **Un budget settimanale o annuale non si converte**: quattro settimane o 4,33? La pagina ne dice i nomi.
- **Le volte che una ricorrente cade nel mese si contano in un posto solo**, `occurrencesInMonth()`. Le uscite fisse partono
  da `next_run`, perché il resto è già fra i movimenti; il piano da `start_date`, perché vuole il mese intero.
- **«Usa come budget» fa vedere prima e scrive dopo**, categoria per categoria, coi budget invariati lasciati stare. Sul
  mese in corso vale da oggi, su uno futuro dal suo primo giorno. Su uno passato non c'è: quel budget è storia.
- **Il limite si dice sotto la voce che ne ha uno diverso**, nella tabella e nel pannello. La differenza fra la bozza e la
  regola si legge, non si scopre.
- **Se i limiti non si leggono il piano si apre lo stesso**, senza «Limite attuale» e senza «Usa come budget»: sono un di
  più, e il confronto con un elenco vuoto direbbe «nuovo» a budget che esistono.

### Trappole

- **Copiare il piano e poi compilare raddoppiava le ricorrenti senza categoria.** La riga copiata ha un altro id, e una
  categoria da confrontare non c'è. Una riga libera ora si riconosce da tipo e nome (`freeKey()`).
- **Il tetto di 400 giri vale solo per `next_run`.** Contando da `start_date` una settimanale di otto anni fa li finisce
  prima di arrivare al mese, e varrebbe zero.

### Come si prova

- `lib/plan.test.ts` e `lib/recurring.test.ts`: chi vince fra budget e ricorrenti, che cosa si salta, le occorrenze.
- `tests/e2e/pianifica-compila.spec.ts`: le righe e i budget si leggono dal database, non dallo schermo.

## PR D — «Effettivo» accanto al previsto

### Cosa è stato deciso, e perché

- **I numeri sono quelli di Analisi per costruzione**: stessa finestra, stesso orologio (quello del server), tutti i
  conti. La issue chiedeva che coincidessero, e due calcoli del mese prima o poi divergono.
- **Tipo e parte sono scesi sotto il nome**, in ogni mese e non solo in quelli con l'effettivo: cinque colonne non stanno
  nei 575 della tabella a 1280, e una tabella che cambia forma da un mese all'altro si rilegge ogni volta.
- **Il colore dice solo «peggio del previsto»**: mettere da parte di più, o spendere di meno, non è un avviso.
- **Una riga libera ha «—», non zero.** Non ha una categoria, quindi non si sa quali movimenti siano suoi.
- **«Fuori dal piano» è nel totale.** Senza, «In tutto» direbbe meno di quanto è uscito.
- **La frase «Ti sono rimasti» c'è solo a mese finito**: prima sarebbe una cifra che scende ogni giorno, accanto a una
  che dice la stessa cosa del piano.
- **Se i movimenti non si leggono il piano resta**, e un avviso lo dice: è ciò che si è scritto a mano.

### Trappole

- **Una categoria può cambiare tipo dopo essere entrata nel piano.** Col tipo salvato nella riga i suoi movimenti
  finivano «Fuori dal piano», e la riga faceva zero. Il tipo ora è quello di oggi, come il nome.
- **Una vendita non prevista si toglieva dalle spese non previste**, e poteva mostrare € 0,00 accanto a una spesa vera.
  Ha una riga sua.
- **I nomi di «Fuori dal piano» arrivavano nell'ordine degli id**, cioè a caso: il più grande sta per primo.

### Come si prova

- `lib/plan-actuals.test.ts`: le somme, la distanza, che cosa è un avviso.
- `tests/e2e/pianifica-effettivo.spec.ts`: le stesse cifre in Pianifica e in Analisi, un mese in corso, uno finito, uno
  futuro. I mesi degli altri scenari stanno nel 2097: un mese cominciato ha un'altra forma.
- La lettura fallita dei movimenti si provoca sul database locale con `revoke select on public.transactions from
  authenticated`, e poi `grant`: `page.route()` non raggiunge le letture del server.

## PR E (#373) — «Svuota il piano»

### Cosa è stato deciso, e perché

- **La conferma prende il posto della riga**, non apre un pannello: dice che cosa se ne va e che cosa resta. Budget e
  movimenti restano, anche i budget già scritti con «Usa come budget».
- **Si tolgono le righe che si avevano davanti, non «tutte quelle del mese».** Se la risposta si perde, Next ripete la
  richiesta quando torna la rete, anche ore dopo (#366): «tutte» porterebbe via un piano rifatto intanto dal computer.
- **Con le righe se ne va anche il piano.** Gli id delle righe copiate derivano da quello del piano: lasciandolo,
  «Copia» le rifarebbe uguali, e la ripetizione le toglierebbe. E la richiesta è una sola: o tutto, o niente. Se nel
  piano c'è una riga che chi svuota non ha visto, il piano resta con quella.
- **La pagina non aspetta il server**, come per ogni riga. Se rifiuta, le righe tornano e la frase lo dice, finché non
  si fa altro.

### Trappole

- **La domanda è più alta della riga, che sta in fondo alla pagina**: sul telefono i bottoni nascevano sotto la barra.
- **«Non manca niente», detto da «Compila», restava sotto il mese vuoto**, dove è falso.
- **Una risposta 500 arrivata dopo la scrittura** dice «è tornato com'era» di un piano che non c'è più. Riprovare è
  innocuo, e la rete che cade non passa di lì.

### Come si prova

- `tests/e2e/pianifica-svuota.spec.ts`, con le controprove in testa. Due controlli della prima stesura restavano verdi
  col difetto rimesso: un avviso accanto spostava la riga più in alto, e un altro salvataggio toglieva l'errore cercato.
