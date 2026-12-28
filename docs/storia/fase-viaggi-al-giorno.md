# Viaggi, quanto al giorno nella valuta del posto — #374

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva

Il vetro diceva «Al giorno € 53,33», ma i prezzi in vetrina sono in yen, e il conto toccava a chi
guardava. Chiesto da Jomar il 2026-12-26, con due decisioni: prima il cambio vero dell'ultima voce, quello
di oggi solo se manca; e sotto, da dove viene.

### La forma, in tre passaggi

- La issue aveva «circa JPY 8.533» piccolo, sotto gli euro. Scartata: in viaggio è la cifra che si
  confronta con un prezzo, ed era la meno visibile.
- La prima tavola le dava una riga sua, «In yen giapponesi, circa · JPY 8.533», e sotto il cambio.
  Nominava lo yen tre volte in tre righe, e il «circa» stava lontano dalla sua cifra.
- Quella scelta toglie una riga: **il cambio fa da etichetta alla cifra**, e «circa» le sta accanto.
- **Il cambio sta sempre su due righe.** Su una entrava a 414 e non a 390: il vetro sarebbe stato di
  due altezze, e sarebbe cresciuto all'arrivo del cambio.

### Quale valuta

`currencyHere()` parte dal paese dove si è (`whereNow()`), non dal viaggio:

- in volo vale il paese d'arrivo. Durante uno scalo quello dello scalo: lì si compra adesso. Se però lì
  si spende la mia valuta, come partendo da casa, vale già quello dove si va;
- atterrati senza una tappa si è ancora lì: di solito è casa, la sera del ritorno, e la riga non c'è;
- passando il cambio di data non si sa se si deve partire o si è arrivati: vale come in volo, come nel
  resto del viaggio;
- prima di partire, fra due tappe, o in una senza un punto sulla mappa, quella del viaggio;
- in un paese con più valute vince quella già spesa, poi quella del viaggio, la mia, la sua;
- se è la mia, o Seichi non la scrive (il dinaro giordano ha tre decimali), la riga non c'è.

### Cosa è stato deciso, e perché

- **È un'indicazione, non un importo**: non si salva e nessun altro numero parte da lì. «Seichi non
  converte» resta vero per i soldi segnati.
- **Si parte da ciò che resta, non dai 53,33**, che sono già arrotondati. Per difetto anche qui, e con un
  margine sul virgola mobile: 8.000 esatti uscivano 7.999.
- **Un rimborso non dà un cambio**: è sempre nella mia valuta. Nemmeno una voce sotto i 50 centesimi:
  1.000 rupie segnate € 0,06 sono un cambio sbagliato fino all'8%, moltiplicato per tutto ciò che resta.
  Vale la voce prima, che si legge ancora «come l'ultima spesa», o il cambio di oggi. Nel pannello della
  spesa la soglia non c'è: lì l'errore resta di una spesa.
- **Un cambio non arrivato si richiede tornando all'app**, non prima. Il pannello della spesa ripartiva
  da capo a ogni apertura; il vetro resta a schermo, e la rete debole di un momento gli toglieva la riga
  fino a domani.
- **Il cambio di oggi si chiede aprendo il viaggio**, ma solo con un budget, un ritorno, e nessuna voce in
  quella valuta. È una richiesta in più allo stesso servizio, con le stesse due valute e lo stesso giorno
  (`fase-viaggi-cambio-di-oggi`).
- **Finché può arrivare la riga tiene il posto, invisibile.** Vale anche per il primo disegno, quando il
  server non sa che giorno è per chi guarda. Se non arriva si chiude, senza un errore: gli euro bastano.
  Misurato da 360 in su con yen, won, rupie e dong; a 320 il cambio va a capo quando arriva, e il vetro cresce.
- **Le parole sono quelle del pannello della spesa**: «come l'ultima spesa», «come l'ultimo cambio»,
  «cambio di oggi». In inglese a 390 vanno su tre righe: accettato, perché ci sono fin dall'inizio.

### Collaudo

- `lib/trip-here.test.ts`: la valuta (tappe, voli, scalo, paesi con più valute), il cambio, l'arrotondamento.
- `tests/e2e/viaggi-al-giorno.spec.ts`: ciò che si legge, quando il cambio si chiede, l'altezza del vetro
  misurata a ogni fotogramma dal primo disegno. Le controprove sono in testa al file.
