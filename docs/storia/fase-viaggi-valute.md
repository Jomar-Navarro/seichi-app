# Viaggi, più valute nello stesso viaggio — #307

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva

Uno scalo o un secondo paese portano un'altra valuta nello stesso viaggio. Fino a qui una spesa
nuova si scriveva nella valuta del viaggio, in quella del profilo o in quella dei contanti
rimasti: per uno scontrino in yuan durante uno scalo bisognava cambiare la valuta del viaggio
e poi rimetterla. Lo yuan era già nell'elenco (`TRIP_CURRENCIES`, #305): mancava il modo di
arrivarci dalla spesa.

### Come è fatto

- **Le valute a portata di tocco** (`currenciesInPlay()`): davanti quella proposta, poi quella
  del viaggio, le altre già usate e la propria. Nel pannello quella davanti è la cifra, le
  altre sono i chip «Scrivi in …».
- **Il tocco scambia di posto** (`pickCurrency()`): la scelta passa davanti e quella lasciata
  prende il suo chip.
- **«Altra valuta»** apre l'elenco completo.
- **I contanti erano già separati per valuta** (`cashByCurrency()`, #306): in pagina una riga
  «Contanti» per ognuna.

### Cosa è stato deciso, e perché

- **Nessuna migration**: la valuta sta già sulla singola voce.
- **Si propone la valuta dell'ultima spesa o dell'ultimo cambio.** La issue diceva solo la
  spesa, ma chi ha appena cambiato dei soldi sta per spenderli. Un rimborso non conta mai: è
  sempre nella propria valuta, anche dove si spende in un'altra.
- **«L'ultima» è la più recente che non sia dopo oggi** (`lastEntry()`), per giorno e con
  l'oggi del telefono; se sono tutte future, come prenotando prima di partire, vale la prima.
  Decide la valuta proposta, il conto («Carta» o «Contanti»), per chi e la categoria; i cambi proposti restano come prima.
- **Il chip lasciato prende il posto di quello toccato**, così un secondo tocco nello stesso
  punto torna indietro.
- **«Altra valuta» c'è anche in un viaggio nella propria valuta**: è l'unica strada per
  scrivere una spesa fatta oltre confine.
- **La valuta del profilo resta fra le sue**: un conto principale in yuan è un'altra richiesta.

### Trovato dalla revisione

- Con due righe di chip, su un telefono basso, «Altra valuta» finiva sotto gli importi rapidi: la zona dell'importo aveva un `min-h` scritto a mano. E la riga in più spingeva il tastierino sotto «Continua»: ora i chip stanno su una riga che scorre (`ChipRow`, v2 §8). Dal computer vanno a capo: col mouse la riga non si scorre, e con quattro valute «Altra valuta» restava fuori.
- L'elenco delle valute, aperto verso l'alto, usciva dallo schermo: `ChoiceMenu` ora è alto quanto il posto che ha.
- Con l'elenco aperto la tastiera fisica scriveva nell'importo dietro.
- «120,» passando allo yen non si poteva più continuare: il separatore in coda ora si toglie (`carryAmount()`).
- Un albergo segnato col giorno del check-in restava «l'ultima» fino a quel giorno, anche per il conto proposto (`entriesToDate()`).

### Collaudo

- `lib/trips.test.ts`: `currenciesInPlay()`, `lastEntry()` e `pickCurrency()`;
  `lib/amount.test.ts`: `carryAmount()`. `lib/trip-money.test.ts`: lo yuan nell'elenco, in
  italiano e in inglese, e i decimali di yuan e yen.
- `viaggi.spec.ts`, «su un telefono basso» (375×667, tre chip): i chip su una riga
  sopra gli importi rapidi, l'ultimo raggiunto scorrendo, l'elenco dentro la finestra (s18,
  s19). Sul computer i chip vanno a capo (s22). Il tasto con l'elenco aperto sta in «uno
  scalo» (s20).
- `tests/e2e/viaggi.spec.ts`: «uno scalo in un'altra valuta» (yen e yuan nello stesso viaggio,
  i centesimi, i due cambi proposti, totali e posizioni a schermo e in `trip_positions`) e «i
  contanti di due valute restano separati».
- Controprove (s8, s16, s17): la valuta sempre del viaggio fa cadere tutti e due sulla spesa che
  deve partire in yuan; la valuta lasciata buttata via fa cadere «una terza valuta» e il secondo
  tocco dello scalo; i contanti raggruppati solo per conto fanno sparire la riga degli yen.
- ⚠️ Le voci si ordinano per data: uno scenario che scrive dall'app e conta su quale sia
  l'ultima semina la cena a ieri (`seedTrip(…, todayNoon(1))`), o di mattina la cena di
  mezzogiorno risulta più recente.
