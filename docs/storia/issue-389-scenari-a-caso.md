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
