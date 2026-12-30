# #389 — gli scenari che cadono a caso

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva (2026-12-30)

Quattro scenari cadevano ogni tanto, e avevano reso rosse tre CI in un giorno. Rilanciati passavano.

## Il fuoco nel pannello di un posto

`viaggi-posti.spec.ts` cadeva su «chiuso il pannello, il fuoco torna alla riga». Sembrava lo scenario troppo svelto: era
l'app.

### Che cosa succedeva

1. Il pannello si chiude, e la sua voce si toglie con `history.go(-1)`.
2. Next riceve il `popstate` e lo crede un ritorno vero. Se la risposta di un salvataggio è appena arrivata e non è ancora a
   schermo, la scarta, rimette i dati di prima e richiede la pagina al server.
3. Il posto tornava per un istante nel giorno vecchio, poi in quello nuovo. La riga che aveva preso il fuoco non c'era più.

Valeva per ogni pannello con dei dati sotto, chiuso con la X, con Esc o col gesto Indietro. Su un telefono lento la finestra
è più larga.

### Com'è fatto

- **Next non vede il passo dei nostri pannelli.** La voce l'abbiamo aggiunta senza dirglielo (`pushState` senza
  indirizzo), e la pagina è la stessa: non ha niente da ripristinare.
- **Solo se l'indirizzo lasciato è quello su cui si è.** Se col pannello aperto si è navigato altrove è un ritorno vero, e
  va a Next. L'indirizzo lasciato lo dice la Navigation API; dove non c'è, il gesto Indietro resta com'era.
- Per i ritorni veri l'ordine non cambia: prima Next, poi noi.

### Trappole

- **L'ascolto in cattura non bastava.** Per un evento che nasce su `window` Chromium chiama gli ascoltatori nell'ordine in cui
  si sono iscritti, cattura o no. Quello di Next c'era già: il nostro fermava l'evento dopo il danno. Ora parte da
  `instrumentation-client.ts`, che gira prima.
- **Trattenere la risposta della rete non lo riproduceva.** La finestra è fra la risposta arrivata e la pagina disegnata: si
  allarga rallentando il processore (`Emulation.setCPUThrottlingRate`), non la rete.

### Come si prova

`viaggi-posti.spec.ts`, «chiuso con Esc / con Indietro appena arriva la risposta»: 10 su 10 rossi senza la correzione, 10 su
10 verdi con lei. A distanze diverse fra risposta e chiusura cadevano 14 prove su 48 (26 col primo tentativo, l'ascolto in
cattura, che non correggeva niente); con la correzione, nessuna.

## La mappa dei posti

`viaggi-posti-mappa.spec.ts` cadeva su «chiusa la mappa, la card c'è ancora». La registrazione della CI mostrava la home:
non era una mappa lenta, si era usciti dalla pagina.

Stessa causa, con un danno in più. Al gesto Indietro Next ridisegnava subito i dati di prima, fra il suo ascoltatore e il
nostro. Lì il posto non ha ancora un punto, e la mappa si smontava da sola. `sync()` credeva di essere ancora sulla sua voce e
la toglieva: il gesto l'aveva già tolta, e si finiva sulla pagina prima.

Con la correzione del fuoco Next quel passo non lo vede. Dove non c'è la Navigation API lo vede ancora, e lì il difetto
restava: ora `takeStep()` dimentica la voce prima di lasciargli il passo.

- **Prova**: 9 uscite su 30 senza nessuna correzione; 5 su 30 con quella del fuoco, tolta la Navigation API. Nello scenario
  nuovo, 5 su 8 senza la riga e 0 su 8 con lei.
- **Trappola**: nove ripetizioni verdi avevano fatto credere che la causa fosse un'altra. Un difetto che capita una volta su cinque
  ne vuole di più, o una finestra più larga.

## Il menu dei conti in Analisi

`analisi.spec.ts` apriva Analisi col conto di un altro, aspettava l'indirizzo giusto, toccava «Tutti i conti», e a volte il
menu non si apriva. Qui l'errore era dello scenario.

Il `redirect` parte a pagina già cominciata, e in quel caso Next carica un secondo documento invece di navigare
(`navigate-reducer.js`, `__next-page-redirect`). `open()` aveva aspettato il primo. Sul secondo il chip si vedeva già, ma il suo
JavaScript non era arrivato, e il tocco andava perso. Ora lo scenario aspetta che anche il secondo sia caricato.

- **Prova**: ritardando di 2,5 secondi il JavaScript del secondo documento, 4 cadute su 4 senza l'attesa, con lo stesso
  errore di allora, e 0 su 4 con lei.
- **Ipotesi scartata**: che il `meta refresh` ricaricasse la pagina dopo il tocco. Il secondo documento è uno solo, e arriva
  prima.

## La riga che vola al dettaglio

`riga-al-dettaglio.spec.ts` chiedeva che la copia salisse di 20 px entro 250 ms dal tocco, e in CI una volta era salita di
16,2. I fotogrammi registrati dicono che l'app aveva fatto il suo: la copia era partita, la macchina si era fermata per circa
140 ms, poi il volo era ripreso fino in cima. Lo scenario misurava la macchina.

- **Il volo che parte al tocco** si prova togliendo ciò che potrebbe aspettare: la risposta è trattenuta e il prefetch, che
  porta lo scheletro, risponde 503. La copia deve salire lo stesso, senza un tempo massimo stretto.
- **La metà del volo** si prende fra i fotogrammi in cui la copia si muove. Prima era la metà della vita dello strato, e al
  ritorno la copia, arrivata, può aspettare ferma che la lista sia pronta: la metà cadeva a volo finito. È caduta così la 3,
  mentre si provava la correzione.
- **Prove**: rallentando il processore 8 volte, il vecchio scenario cade 4 volte su 6 (una con 16,2 px) e il nuovo 0 su 8. Un volo
  che aspetta la testata lo fa cadere, con la copia ferma a 0 px.
- **Trappola**: un prefetch interrotto (`route.abort()`) fa credere a Next di essere senza rete. Si risponde 503.

## Che cosa resta

- **Uno scenario che cade a caso può avere ragione.** Due su quattro erano difetti dell'app, e rilanciare li avrebbe nascosti.
- **La registrazione della CI si guarda per prima**: dice dove si era davvero. Per la mappa la issue descriveva un'altra cosa.
- **Un tempo d'orologio in uno scenario misura la macchina.** Si trattiene la causa, o si guarda il movimento.
