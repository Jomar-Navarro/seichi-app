# Viaggi, i regali d'andata e di ritorno — #372

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva (2026-12-28)

I regali di un viaggio stavano in una lista sola, «Regali da portare»: quelli per chi si va a trovare e quelli
da comprare là per chi è rimasto a casa erano mescolati. E il nome di chi li riceve si riscriveva ogni volta,
aprendo il pannello di ogni regalo.

### Le decisioni

- **Due sezioni, andata e ritorno**, e un regalo si scrive già dentro la sua.
- **Quelli scritti prima non si indovinano.** Stanno in «Da smistare», con due comandi per riga, finché
  qualcuno li tocca. Metterli tutti all'andata sarebbe stato quasi sempre giusto e qualche volta falso, senza
  che si vedesse.
- **Le persone sono dell'account, non del viaggio**: a chi si fanno i regali non cambia da un viaggio all'altro.
  E non sono i compagni di viaggio (`trip_people`), che dividono le spese.
- **Il regalo tiene il nome, non un riferimento.** Togliere una persona dall'elenco vuol dire «non propormela
  più», non «cancella ciò che ho scritto». Il prezzo è che correggere un nome non corregge i regali vecchi.
- **I nomi già scritti entrano nell'elenco da soli**, una volta, quando nasce la tabella.
- **Un regalo che cambia verso va in fondo** alla sezione nuova: il posto che aveva era di un altro elenco.
- **Trascinando si riordina una sezione, non si cambia verso.** Per quello c'è il pannello.

### Le tavole, due volte

La prima versione era corretta e sembrava generata: ogni sezione una card col suo titolo e il conteggio, le
persone in cima come una fila di chip con la ✕, una frase di spiegazione per ogni cosa. Jomar ha chiesto di
ripassarla con le skill di design. La seconda, approvata:

- un foglio solo con due gruppi, invece di una pila di card;
- le persone dietro «Persone»: si aprono ogni tanto, non stanno in mezzo a ciò che si guarda sempre;
- il nome a destra in colonna, senza ripetere «Per» su ogni riga;
- mentre si scrive, la frase che continua («Tè verde», «Per Giulia») al posto di un secondo campo.

### Come è fatto

- `20261203_trip_gifts`: `trip_tasks.leg`, senza default, che solo un regalo può avere; `gift_people`, con RLS,
  unica per utente senza distinguere le maiuscole. Va rilasciata prima del codice.
- `taskList()` dice in quale elenco sta una riga, e la usano la pagina dei promemoria e i conteggi del viaggio.
- `TripTaskRows` tiene ciò che «Da ricordare» e i regali hanno in comune, `TripGifts` il foglio, `GiftPeople`
  la scelta di un nome, la stessa nella riga e nel pannello.
- L'archivio dei dati porta le persone in un file loro, e il verso di ogni regalo.

### Trovato lavorandoci

- **Il foglio scivolava di 4 punti a sinistra** mettendo il fuoco sul campo del nome. Il fondo che si alza
  trascinando una riga sporgeva anche da ferma, dalla #345, e il browser portava in vista la parte in più. Si
  è visto in una fotografia, non in una prova: ora sporge solo la riga alzata, e una prova misura che il
  foglio non abbia niente da scorrere.
- **L'errore di «Da smistare» sarebbe sparito col suo gruppo.** Smistato l'ultimo regalo il gruppo se ne va, e
  se il server rifiuta è lui che doveva dirlo: lo tiene il foglio.
- **Toccare un nome chiudeva la tastiera**, e Invio non aggiungeva più: il tocco non prende il fuoco.
- **Le prime prove del viaggio chiuso passavano senza guardare niente**: cercavano dentro un elemento che
  nell'app non esiste. Ora le stesse ricerche trovano i comandi a viaggio riaperto.

### Trovato dalla revisione

Code review e lettura indipendente, prima del merge. Ogni caso ha la sua prova.

- **Un nome lasciato a metà vinceva su quello toccato dopo**: scritto «Ad» e poi toccata Yuki, il regalo era
  per «Ad», che entrava anche nell'elenco di tutti i viaggi.
- **Il campo del nome si riprendeva il fuoco** tornando alla riga di prima, e il regalo scritto dopo diventava
  una persona.
- **Smistare un regalo tolto da un altro dispositivo lo rimetteva**, con il testo di prima: l'`upsert` dei
  promemoria lo inseriva di nuovo. Lo smistamento ha la sua action, che cambia solo il verso.
- **Un nome rifiutato dal server si perdeva**: ora si riprova, come un regalo.
- **Chi si toglieva dall'elenco restava scelto** per il regalo dopo. Nel pannello è il contrario: chi non è più
  in elenco resta fra le scelte, o toccandone un altro per sbaglio non si tornava indietro.
- **L'Invio che conferma i caratteri giapponesi** aggiungeva il nome a metà. Per la ricerca dei posti il caso era
  già risolto: ora la condizione è una sola, `isComposing()`.
- **Il fuoco andava perso** smistando, togliendo un nome, confermandone uno o annullando con Esc.

Resta: cambiando verso dal pannello, alla chiusura il fuoco non torna alla riga, che è rinata nell'altra sezione.
Succede già a chi elimina qualcosa da un pannello, in tutta l'app.

### Collaudo

- `supabase/tests/regali.test.sql` (24 prove), con quattro difese tolte una alla volta; la migration provata
  anche su dati di prima (due utenti, un viaggio chiuso, lo stesso nome scritto in due modi) e rieseguita.
- `lib/trips.test.ts` per `taskList()` e `samePerson()`.
- `tests/e2e/viaggi-regali.spec.ts`, otto scenari, con le controprove r1–r20 tutte viste rosse; `viaggi-budget`,
  `viaggi-ordine` e `archivio` adeguati.
- Le schermate vere confrontate con le tavole, telefono e computer, scuro e chiaro.
