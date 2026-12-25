# Viaggi, il riepilogo per il gruppo — #308

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva

Gli altri del gruppo non usano Seichi, e chi tiene i conti deve dire loro quanto si è speso e chi
deve quanto a chi. La #308 chiedeva un testo semplice, leggibile in una chat, da mandare con un
tocco. L'altra metà della issue è il cambio di oggi.

### Com'è fatto

- **Il testo** lo scrive `tripSummary()` (`lib/trip-summary.ts`), pura, nella forma della tavola
  approvata. I numeri sono quelli del pannello «Con il gruppo», dalle stesse fonti:
  `trip_positions`, `settleUp()`, e `groupTotal()`, che prima era scritto dentro il pannello.
- **Il bottone** è `TripSummaryButton`, in fondo al pannello: `navigator.share({ text })`, o gli
  appunti dove il browser non sa condividere. Niente passa da un server.
- **La firma** è `getProfileName()`, letta accanto al viaggio.

### Cosa è stato deciso, e perché

- **Chi scrive sta in fondo, e i pagamenti seguono l'ordine dei nomi**, come nella tavola. Il
  pannello tiene l'ordine di `settleUp()`, che comincia da chi deve di più.
- **Il nome del profilo, intero, com'è scritto.** Senza nome «Io» (e «Anna → me»), e così pure
  se un altro del gruppo ha lo stesso nome: «Marco → Marco» non direbbe chi paga. Mai
  `displayName`: ripiega sull'inizio dell'indirizzo email, che finirebbe nella chat di altri.
- **Il nome si legge con la pagina**, una riga di `profiles` in parallelo alle letture del viaggio.
  Quello del layout sul telefono non c'è: lì la promise della barra laterale non parte (#108).
  Chiederlo al tocco vorrebbe dire aspettare la rete prima di `share()`, e il permesso del tocco
  scade.
- **I rimborsi già fatti si elencano, uno per riga**, e solo se ci sono: «Per pareggiare» ne tiene
  conto, parte e pagato no, e chi rifacesse i conti non li farebbe tornare.
- **«Siamo pari.»**, non «Siete pari» come nel pannello: lo dice uno del gruppo.
- **Dopo la condivisione non si dice niente.** Il browser sa che il testo è passato a un'altra
  app, non che qualcuno l'ha spedito. Chiudere il foglio (`AbortError`) non è un errore.

### Scartato

- **Copiare da soli quando la condivisione non riesce.** `share()` consuma il permesso del tocco
  (Web Share, passo 7 dell'algoritmo), e Safari e Firefox lo pretendono per scrivere negli
  appunti: su un iPhone la copia sarebbe stata rifiutata a ogni tentativo, e il testo non si
  sarebbe avuto mai. Il bottone diventa «Copia il riepilogo», e la copia ha un tocco suo.
- **Il nome dai claims della sessione**: è quello della registrazione, e cambiarlo in Profilo non
  li tocca.
- **Il grassetto con gli asterischi**: fuori dall'app che lo capisce restano asterischi.

### Trappole

- **Un secondo `share()` col foglio ancora aperto viene rifiutato.** Il doppio tocco si ignora
  (`ARM_MS`), o il pannello direbbe «non è riuscita» mentre il foglio si apre.
- **WebKit ha avuto condivisioni che restano appese** dopo la chiusura del foglio (bug 216913 e
  231995, corretti): la promise non risponde e ogni `share()` dopo è rifiutata. Per questo il
  bottone non si spegne mentre aspetta, e il tocco dopo lo porta su «Copia».
- **A viaggio chiuso il profilo può cambiare valuta, e il messaggio ne porta il simbolo nuovo**,
  come il pannello (#171: cambia il simbolo, non i numeri). Chi lo riceve non può saperlo:
  l'unica via per averlo giusto è mandarlo prima di cambiare valuta.
- **Condivisione e appunti esistono solo in un contesto sicuro**: dalla LAN in http il bottone è
  «Copia» e dice di non poterlo fare. Sul telefono si prova dal deploy.

### Collaudo

- `lib/trip-summary.test.ts`: il caso di prova del modello, un rimborso, i conti pari, nessun nome,
  nessuna data di ritorno, l'inglese. Il testo si confronta intero.
- `tests/e2e/viaggi-riepilogo.spec.ts`: un telefono finto col permesso di Safari, che vale finché
  dura il tocco e che `share()` consuma; gli appunti sono quelli veri. Controprove r1-r7.
