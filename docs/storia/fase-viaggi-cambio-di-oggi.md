# Viaggi, il cambio di oggi — #308

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva

La prima spesa in una valuta non aveva niente da cui ricavare gli euro: né contanti, né una spesa
prima di lei. Il pannello diceva «Quanto ti è costata lo scrivi dopo», e alla cassa bisognava sapere
il cambio a memoria. Era il terzo gradino della proposta (`modello.md` § 3), rimasto vuoto dalla #305.

### Come è fatto

- **Il servizio è Frankfurter**: gratuito, senza chiave, con le 82 valute dei viaggi verso tutte e
  cinque quelle del profilo. Il suo cambio è una media fra quelli di riferimento delle banche
  centrali: non è il cambio ufficiale di nessuna, e non è quello della carta.
- **Lo chiama il server**, da `GET /api/cambio?da=JPY&a=EUR`, che risponde un numero oppure `null`.
- **Lo chiede il pannello** (`useTodayRate()`), solo se in quella valuta non ci sono contanti né una
  voce col suo prezzo dallo stesso conto. Dalla seconda spesa in poi non si chiede più.
- **`proposeAmount()` resta pura**: riceve il cambio come ultimo argomento, e lo guarda per ultimo.
- **Non si salva niente**, e non c'è una migration. Restano gli euro della spesa, e la prossima si
  propone da loro: «come l'ultima spesa».

### Cosa esce da Seichi

Due valute e un giorno: `GET /v2/rate/JPY/EUR?date=2026-12-24`, dal server di Vercel. Mai l'importo, il
viaggio, le persone, un cookie o l'indirizzo di chi usa l'app. Il giorno è quello del server: quello del
telefono direbbe da che parte del mondo si chiede, e il servizio dà comunque l'ultimo cambio uscito.

Lo gestisce Line of Flight B.V., di Amsterdam. Dichiara (letto il 2026-12-24): server nell'Unione
europea; nessun registro delle richieste, salvo l'IP di quelle malformate; Cloudflare davanti, che gli IP
può trattarli fuori dall'Unione. Qui l'IP è quello di Vercel. L'attribuzione è gradita e non dovuta: a
schermo non c'è.

### Cosa è stato deciso, e perché

- **Una route e non una server action**: Next spedisce le action una alla volta, e un servizio lento
  terrebbe in coda «Salva» (#150).
- **Tre secondi, poi si scrive a mano.** Il telefono ne aspetta sei, perché in mezzo c'è la sua rete. Un
  servizio che tace, che è fermo o che risponde altro per chi scrive è lo stesso: la proposta non arriva.
- **Mentre si aspetta non si dice che manca**: sarebbe già una risposta. La tavola non disegnava l'attesa,
  e il posto degli euro resta vuoto ma c'è, nel primo passo e nei dettagli: quando arrivano niente si sposta.
- **Ciò che si scrive a mano vince**, anche se il cambio arriva dopo. Chi è già nel campo, ancora vuoto,
  trova la proposta selezionata: se no «30» e «31,50» farebbero 3031,50.
- **Ogni risposta resta della sua valuta**: quella dei baht, arrivata quando si è già passati ai ringgit,
  non diventa il loro cambio.
- **Un cambio più vecchio di una settimana non è «di oggi»** e non si propone. Una spesa datata indietro
  invece riceve comunque quello di oggi, che è ciò che l'etichetta dice.
- **Le frasi sotto gli euro sono due.** Con la carta avvisa che può usarne uno un po' diverso, e che si
  corregge con l'addebito; per chi paga in contanti, o se ha pagato un altro, non c'entrerebbe.
- **Un guasto del servizio si registra una volta all'ora per causa**, o si scoprirebbe a ogni spesa. Una
  rete lenta o assente dal telefono non è un guasto.

### La cache

- **Il giorno sta nell'indirizzo per lei.** Di una risposta scaduta Next dà prima quella vecchia e la
  rinfresca dopo: senza, la prima spesa di un viaggio avrebbe il cambio dell'ultima volta che qualcuno ha
  chiesto quella valuta.
- **Sei ore sono il massimo.** Ogni salvataggio fa `revalidatePath("/", "layout")`, e per Next anche la
  `fetch` di una route porta quel tag. L'ha trovato lo scenario: due richieste dove ne aspettava una, solo
  insieme agli altri. Costa una richiesta in più a un servizio che non ha quote: una copia nostra in
  memoria sarebbe un'altra cache da capire.

### Collaudo

- `lib/trips.test.ts`: il gradino viene dopo i contanti, l'ultimo cambio e l'ultima spesa.
  `lib/today-rate.test.ts`: l'indirizzo, una risposta vera, e quelle da rifiutare.
- `tests/e2e/viaggi-cambio.spec.ts`, con un servizio finto (`support/rates.ts`): che cosa gli arriva,
  intestazioni comprese; quando tace, è fermo o risponde altro; il cambio che arriva tardi. Le controprove
  sono in testa al file.
- Una controprova è rimasta verde: prima di chiedere il cambio si aspettavano i conti, e non difendeva
  niente. Tolta, il cambio arriva prima.
- Il servizio vero non lo chiama nessuna prova. Una volta, a mano, `todayRateUrl()` e `readTodayRate()` su sei
  coppie vere: cinque cifre significative anche per dong e rupie indonesiane, millesimi di centesimo l'uno.
