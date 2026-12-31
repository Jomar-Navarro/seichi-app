# #394 — i promemoria di un viaggio che avvisano

> Storia del progetto. Le regole che ne discendono stanno in `.claude/rules/promemoria.md` e `notifiche-telefono.md`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Che cosa (2026-12-31)

Il secondo pezzo delle notifiche, dopo la #167: a una cosa da ricordare o a un regalo si danno giorno,
ora e quanto prima avvisare; a un elenco di regali un avviso solo, che conta ciò che manca quando
arriva. Prototipo da usare, approvato da Jomar il 2026-12-30.

Deciso con lui: data, ora e avviso come nel calendario del telefono; accanto alla data libera i giorni
pronti del viaggio; l'ora è quella del posto in cui si è. Fuori: «Fatto» e «Più tardi» dalla notifica,
le ripetizioni.

### L'ora di là

Si scrive in Italia «14 gennaio, 18:30» pensando a Tokyo. Quindi giorno e ora si salvano senza fuso, e
l'istante si ricava a ogni giro da dove si è quel giorno (`trip_zone_at()`): il volo che deve ancora
partire, quello appena atterrato, la tappa. Salvato, l'istante resterebbe quello di prima quando una
tappa si sposta.

- **Il fuso di un punto** viene da un pacchetto senza dipendenze (`@photostructure/tz-lookup`), solo sul
  server. Un servizio esterno avrebbe saputo dove si va. Postgres conosce i fusi, non i loro confini:
  provati tutti i 426 nomi che il pacchetto può dare, li riconosce tutti.
- **Se il viaggio non lo dice** (prima di partire, una tappa senza un punto) vale il fuso del
  dispositivo; nella campanella, che un dispositivo non ce l'ha, quello di chi ha scritto.
- **La regola è scritta due volte**, in SQL per decidere e in `placeAt()` per dire mentre si scrive
  «Riceverai un avviso giovedì 14 gennaio alle 17:30, ora di Tokyo», coi casi uguali nei due file di prove.

### Il giro

- **Ogni minuto**, non più ogni quarto d'ora: «alle 18:30» non può voler dire le 18:44. I tentativi si
  diradano, e lo storico di pg_cron si pulisce, o crescerebbe di 1440 righe al giorno.
- **Un momento già passato quando lo si scrive non avvisa** (`alert_set_at`): una cosa scritta alle 15
  per le 9 sarebbe partita subito.
- **Un avviso in coda si riscrive a ogni giro**: se il primo tentativo non è andato, il secondo conta i
  regali che mancano adesso, e una cosa spuntata nel frattempo non parte.
- **Arriva sempre nella campanella**, anche a notifiche spente: è ciò che l'app promette quando lo dice.

### Perché non arriverà

Un avviso scelto con le notifiche spente è un avviso perso. Il pannello lo dice nello stesso posto in cui
direbbe quando arriva, e le accende da lì, senza perdere ciò che è scritto. Bloccate, o su iPhone fuori
dalla schermata Home, spiega dove andare.

### Dopo la prima prova sul telefono

Jomar ha trovato in un minuto quattro cose che le verifiche verdi non avevano visto:

- **il calendario tagliato** nel pannello dell'elenco. Galleggia, e un foglio con un campo solo resta alto
  quanto il campo. Gli scenari passavano perché Playwright scorre fino a ciò che tocca, e gli scatti erano
  stati fatti sui pannelli più alti. Ora il foglio sale quanto serve (`roomInSheet()`), e uno scenario apre
  il calendario in ogni pannello dell'app, su due telefoni;
- **l'anticipo mancava sull'elenco**: chiesto dall'inizio, era solo sul singolo regalo (`20261208`);
- **«Arriva domenica, se ti manca ancora qualcosa»** sembrava un pacco, e regali da ricevere: «Riceverai un
  avviso domenica…, se non hai ancora preso tutti i regali da portare»;
- **«Avvisami»** non diceva che vale per tutti: «Avvisami di tutti».

### Le prove

Il «quando» sta in pgTAP, con sette difetti reintrodotti. Due sono passati inosservati, e le loro
prove sono state aggiunte: la gita il giorno stesso in cui si arriva in città, e un avviso mai partito
che sarebbe arrivato l'indomani. Lo schermo sta in `viaggi-avvisi.spec.ts`, con cinque controprove.

La rilettura ha trovato il fuoco perso: accese le notifiche dal pannello il comando sparisce, e chi usa
la tastiera ricominciava dall'inizio della pagina.
