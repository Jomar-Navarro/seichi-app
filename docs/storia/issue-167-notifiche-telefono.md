# #167 — gli avvisi sul telefono

> Storia del progetto. Le regole che ne discendono stanno in `.claude/rules/notifiche-telefono.md`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Che cosa (2026-12-30)

Jomar ha chiesto di anticipare le notifiche, per avere poi promemoria di viaggio come quelli del
calendario (#394). Questo è il primo pezzo: accenderle, provarle, e un avviso vero, il rinnovo di un
abbonamento il giorno prima alle 09:00. Il prototipo da usare, approvato lo stesso giorno, copre
tutt'e due.

Deciso con lui: niente importi sullo schermo bloccato, un avviso solo per cosa, la pagina
«Notifiche» in Preferenze.

### Chi spedisce

Tre strade guardate:

- **Un Vercel Cron.** Sul piano gratuito parte una volta al giorno: né le 09:00 di ogni fuso né
  l'ora di un promemoria.
- **Una Edge Function di Supabase.** Un secondo ambiente (Deno) da rilasciare e tenere allineato, con
  una copia dei dizionari.
- **Il database che chiama l'app**, scelta. pg_cron guarda ogni quarto d'ora che cosa è dovuto, e solo
  allora pg_net fa una POST a una route dell'app. La richiesta porta già tutto, quindi la route non
  legge niente e la chiave segreta di Supabase resta fuori da Vercel.

pg_net spedisce una volta e tiene la risposta sei ore: chi ritenta è `send_due_pushes()`, che al giro
dopo legge l'esito.

**Nessuna dipendenza per cifrare**: `lib/web-push.ts` sono due pagine di standard (RFC 8291 e 8292),
provate coi vettori pubblicati, contro un pacchetto con le sue dipendenze.

### Ciò che si è visto scrivendolo

- **Un avviso senza scadenza mente.** La prima forma ritentava per dodici ore: un avviso delle 20:59
  sarebbe arrivato di notte, e «domani» sarebbe stato oggi. Da qui `expires_at`, che arriva anche al
  servizio del telefono come `TTL`.
- **«Gone» in un codice HTTP avrebbe cancellato tutti**: un deploy senza la route risponde 404.
- **Una sessione finisce anche da sé.** Legare l'iscrizione alla sessione spegne chi esce; ma chi
  rientra dopo una scadenza avrebbe trovato gli avvisi spenti senza saperlo. `PushSync` li rifà.
- **Il tocco perso.** Lo scenario «chi esce e rientra» toccava due interruttori di fila, e il secondo
  veniva ignorato mentre il primo si salvava.
- **La salute del job diceva il falso.** Un passo delle notifiche rotto da due notti rendeva vecchia
  l'ultima riuscita, e l'app dichiarava fermi i movimenti ricorrenti, che ogni notte c'erano stati.
  «Non gira più» ora si misura dall'ultimo giro.

### La review

Nove punti, corretti insieme. I due che avrebbero fatto più danno:

- **Gli avvisi potevano smettere con «Attive» scritto in Preferenze.** Un'iscrizione che il servizio
  aveva dato per morta spariva dal database, e il browser la ridava uguale a chi riaccendeva. Ora si
  segna (`gone_at`), e `connectDevice()` ne chiede una nuova, da sé una volta al giorno.
- **Lo stesso avviso due volte.** La prova dell'invio era legata all'iscrizione, che cambia spegnendo e
  riaccendendo: ora è legata al dispositivo.

### Le prove

Le regole del «quando» stanno in pgTAP, con quattro mutazioni diventate rosse dove dovevano. Il
Chromium dei test non sa iscriversi: lì permesso e iscrizione sono finti. La catena intera è stata
provata in un Chrome con finestra contro il database locale: l'iscrizione al servizio di Google, la
prova, e «Domani si rinnova…» partito da `send_due_pushes()`.

### Limiti accettati

- Con più account sullo stesso telefono, il tocco su un avviso apre Seichi sull'account attivo, che
  può non essere quello dell'avviso.
- Se all'uscita il servizio di accesso non risponde, la sessione resta viva sul server, e con lei gli
  avvisi su quel dispositivo. Il guasto si registra; da un altro dispositivo li chiude «Esci dagli
  altri dispositivi».
- Se il database resta fermo dalle 09:00 alle 21:00, l'avviso di quel giorno non parte. Lo dice
  l'email.
