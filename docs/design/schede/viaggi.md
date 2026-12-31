# Scheda — Viaggi

> #303. Si usa **dopo** `docs/design/zen-glass-v2.md`, che ha la precedenza su
> tutto ciò che qui non è detto. I rimandi «v2 §n» e «Dn» puntano a quel file.
> Il riferimento visivo sono i canvas approvati di Conti, Obiettivi e del
> pannello del movimento: stessi materiali, stessa riga, stessa lista.
> La pagina è nuova: non c'è un «oggi» da cui partire.
> **Mockup approvato da Jomar il 2026-12-22**: canvas «Seichi · Viaggi (#304)» su
> Claude Design. Per «Nuova spesa» ha scelto la **A**; le tavole **B** (5 e 19)
> restano nel canvas come confronto e non si costruiscono. Le tavole della mappa a
> tutto schermo (22-24) sono nate con l'approvazione, dalla sua richiesta di avere
> più modalità, e si guardano prima della #320. Come si muovono i soldi:
> `docs/progetti/viaggi/modello.md`.
> **La pagina del viaggio è stata rifatta con la #312**, su otto tavole nuove approvate da
> Jomar il 2026-12-22: i §§ 1, 2 e 4 e il budget descrivono quelle. Le tavole 1, 2, 7, 11 e
> 13-17 del § 8 sono superate.
> **Tappe e mappa hanno le loro tavole**, approvate da Jomar il 2026-12-23 con l'ingresso
> **B** (la sezione nella pagina del viaggio): le 20-24 del § 8 sono superate.
> **I posti da vedere** (#378) hanno un prototipo da usare, approvato da Jomar il 2026-12-28, e un altro
> per la mappa, approvato il 2026-12-29.
> **Come si muovono**, il mezzo fra due tappe e il 3D: `viaggi-movimento.md`, dal prototipo
> approvato lo stesso giorno.

---

## 1. A cosa serve

Si apre per tre ragioni, in quest'ordine di frequenza:

1. **Sapere quanto si può ancora spendere**, in tutto e oggi.
2. **Registrare una spesa appena fatta**, in piedi, con una mano, spesso con la rete lenta.
3. **Fare i conti col gruppo**, di solito una volta, alla fine.

Prima di partire la ragione è un'altra: le cose da ricordare e i regali, quelli da portare e quelli da
riportare.

## 2. Un viaggio (telefono, 414 px)

Una pagina sola, dall'alto in basso:

- **Intestazione**: il nome, sotto le date e chi viene; prima di partire «Mancano 12
  giorni». Un comando solo: «Modifica».
- **Il vetro** (D12): «Puoi ancora spendere», la cifra, la barra con speso e budget, e quanto
  al giorno. Senza budget «Hai speso» e «Decidi quanto spendere».
  - **Quanto al giorno, nel posto** (#374): sotto gli euro la stessa cifra nella valuta del paese dove
    si è, «circa **JPY 8.533**», in colonna e con lo stesso peso. Alla sua sinistra, in piccolo e sempre
    su due righe, il cambio e da dove viene: «1 € = 160 JPY», «come l'ultimo cambio». La valuta si
    legge solo lì: niente «in yen giapponesi». Dove si spende la mia valuta, o se il cambio non
    arriva, la riga non c'è.
- **Contanti** e **Con il gruppo**, una riga l'uno. La prima dice quanti ne restano e segna un
  cambio; la seconda apre i conti («Devi al gruppo», «Per pareggiare») e in fondo ha «Manda il
  riepilogo». Da soli non c'è.
- **Aggiungi spesa**, l'unico bottone pieno.
- **Tappe** (#319): quella di oggi e la prossima, con l'alloggio, e «Vedi tutte e 3». Coi voli (#340)
  sotto il titolo c'è il conto, «3 tappe · 4 voli · 2 scali», e fra le righe i voli da prendere. Senza
  tappe né voli una riga, «Aggiungi tappe e voli». **Nei giorni di volo sale subito sotto il vetro.**
- **Oggi a Tokyo** (#378), sopra le tappe: i posti di oggi da spuntare, e «Vedi tutto». Nel giorno in cui si
  cambia città ce ne sono due. Se per oggi non c'è niente, la sezione non c'è.
- **Le tue spese**: una colonna per giorno, con la linea di quanto si può spendere al giorno;
  sotto, le categorie su una scala sola, e il limite come tacca. Se non c'è un'altra
  cifra con cui confrontarla la barra non c'è: sarebbe sempre piena. Toccare una categoria apre il
  suo limite.
- **Promemoria**: una riga per elenco con quante cose sono fatte, che porta alla loro pagina: da
  ricordare, regali per l'andata, regali per il ritorno, e da smistare finché ce n'è. A viaggio chiuso
  una riga vuota non c'è. Prima di partire gli elenchi stanno interi subito sotto il vetro.
- **Ultime spese**: le prime tre, poi «Vedi tutte e 10», per giorno (D3). A destra la **mia
  parte**, sotto l'importo di cui è una parte.
- **Altro**: «Chiudi il viaggio», dal giorno della partenza, attivo solo da pari; altrimenti
  dice quanto manca. Prima di partire, se non c'è altro, la sezione non c'è.

## 3. Nuova spesa

Un pannello, come il movimento (30d), con lo stesso tastierino.

- **Primo passo, l'importo**, con gli euro sotto che si aggiornano mentre si scrive. Parte
  nella valuta dell'ultima spesa o dell'ultimo cambio, la prima volta in quella del viaggio;
  un rimborso non conta. «L'ultima» è la più recente che non sia dopo oggi (se sono tutte
  future, la prima dell'elenco): vale anche per il conto, per chi e la categoria.
  - Sotto, su una riga che scorre (v2 §8) e dal computer va a capo, un chip «Scrivi in …» per
    ogni altra valuta in gioco: quella del viaggio, quelle già usate, la propria (il volo pagato
    in euro). Il chip toccato e la valuta lasciata si scambiano di posto, così un secondo tocco
    torna indietro.
  - **«Altra valuta»** apre «Scegli la valuta» (sotto): è la strada per uno scalo, e c'è
    anche in un viaggio nella propria valuta.
  - Una valuta estera porta il codice e mai il simbolo, e coi suoi decimali: in yuan c'è il
    tasto della virgola, in yen no.
- **Secondo passo**, già compilato perché di solito basti «Salva»:
  - **Chi ha pagato**: io, di partenza.
  - **Con cosa hai pagato**: «Carta» o «Contanti», solo se pago io. Il conto è l'ultimo usato
    nel viaggio, scritto sotto con «Cambia»; quello dei contanti nasce da solo.
  - **Per chi**: gli stessi dell'ultima spesa; la prima volta tutti. Accanto, la
    parte di ognuno («€ 20,00 a testa»).
  - Categoria, data, nota.
  - **Importo in euro**: modificabile, per scrivere l'addebito vero della carta.
- **Gli euro proposti dicono da dove vengono**, in testo secondario: «dai tuoi
  contanti», «come l'ultima spesa», «cambio di oggi». Senza niente da proporre, il
  campo degli euro è vuoto e lo si compila.
- **Il cambio di oggi** (#308) arriva da un servizio, quindi può tardare: intanto il suo posto
  resta vuoto e non si dice che manca, e quando arriva niente si sposta. Sotto il campo degli
  euro una frase invita a correggerlo, e a chi ha pagato con la carta dice che lei può usarne
  uno un po' diverso.

Chi ha pagato e per chi sono due file di chip coi nomi (la **A**, scelta il
2026-12-22). Scartata la **B**, una riga per persona con un segno per «ha pagato» e
uno per «partecipa»: più lunga, e con gli importi diversi le colonne si stringono.

**Quote diverse** (#303, decisione 6). Sotto «Per chi» un selettore, «Parti uguali»
di partenza oppure «Importi diversi»: ogni partecipante ha un campo, nella valuta
della spesa, con gli euro accanto. Finché la somma non fa l'importo il bottone è
spento e una frase dice quanto manca o avanza («Mancano JPY 1.000 da assegnare»).

### Ho cambiato dei soldi

«Ho cambiato dei soldi» serve per l'agenzia e per
il prelievo, dalla riga «Contanti». Due importi, perché sono quelli scritti sulla ricevuta:

- **«Quanto hai dato»**, in euro, commissioni comprese, e da quale conto;
- **«Quanto hai ricevuto»**, con la sua valuta, e in quale conto stanno i contanti.

Sotto, il cambio vero che ne risulta: «1 € = 160 JPY». Un cambio già scritto è una riga
fra le voci del viaggio, «Soldi cambiati», e da lì si corregge. Nella pagina del viaggio
una riga dice quanti contanti restano («JPY 24.000», € 150,00), una per valuta.

### Il budget del viaggio (#312)

- **Il budget** è un campo del viaggio, facoltativo: «Quanto vuoi spendere». È solo mio, e
  conta anche ciò che si paga prima di partire.
- **Un limite** è di una categoria, «In tutto» o «Al giorno». Vicino al limite la barra prende
  l'ambra, oltre il rosso; non blocca niente.

### I promemoria (#312)

«Da ricordare» e «Regali». Si scrive e si preme Invio, uno dopo l'altro; toccando una riga si aggiunge
quando, o per chi. Ciò che è fatto resta al suo posto, barrato. Si mettono in ordine trascinandoli
(più sotto, «Riordinare»), e uno nuovo va in fondo.

### I regali (#372)

Tavole approvate da Jomar il 2026-12-28, sul canvas «Seichi · Regali d'andata e di ritorno».

- **Un foglio solo, due gruppi**: «Per l'andata» e «Per il ritorno», ognuno con la sua riga per scrivere
  («Cosa porti», «Cosa riporti»). Il nome di chi lo riceve sta a destra, in colonna, senza «Per».
- **Mentre si scrive** sotto la riga la frase continua: «Per», e i nomi da toccare. Quello scelto resta per
  il regalo dopo. «+ Nome» lascia il posto a un campo sulla stessa riga: niente pannelli.
- **I nomi sono gli stessi in ogni viaggio.** «Persone», accanto al titolo, apre l'elenco, da cui si toglie
  un nome con un tocco e senza conferma: i regali già scritti lo tengono.
- **«Da smistare»** sta in cima finché c'è un regalo scritto prima delle due sezioni: su ogni riga «Andata» e
  «Ritorno». Con l'ultimo sparisce, e non torna.
- **Nel pannello di un regalo** «Per chi» sono gli stessi nomi, e «Per quando» sceglie il verso; cambiandolo
  il regalo va in fondo all'altra sezione.
- **A viaggio chiuso** si leggono soltanto, e una sezione vuota non c'è.

### Gli avvisi (#394)

Prototipo da usare, approvato da Jomar il 2026-12-30.

- **Nel pannello di una riga** «Data», accanto «Ora» quando un giorno c'è, e sotto «Avviso»: come nel
  calendario del telefono, da «All'ora stabilita» a «1 settimana prima». Senza un'ora arriva alle 09:00.
- **In cima al calendario** i giorni pronti: il giorno prima di partire, quello prima di tornare, l'ultimo.
  I giorni del viaggio sono ombreggiati, quelli passati spenti.
- **Sotto l'avviso una frase sola**: quando arriva, con «ora di Tokyo» se là l'orologio è un altro; o che il
  momento è passato; o che le notifiche qui sono spente, con «Attiva le notifiche».
- **Sulla riga** giorno, ora e una campanella finché deve arrivare. Fatta la cosa, spariscono.
- **Un elenco di regali** ha il suo avviso accanto al titolo: «Avvisami di tutti», poi quando arriva, «25 gen,
  10:00». Le scelte sono quelle di un regalo solo, tranne «Nessuno»: si toglie l'avviso. Non c'è se
  non manca niente.
- **Dall'avviso** si arriva alla riga, accesa un momento, o all'elenco.

### Il riepilogo per il gruppo (#308)

Gli altri non usano Seichi. Dal pannello «Con il gruppo» un tocco manda in chat un testo
semplice: nome e date, speso in tutto, la parte di ognuno e quanto ha pagato, i rimborsi già
fatti se ce ne sono, e «Per pareggiare» con le frecce, o «Siamo pari.».

- **Chi scrive ha il suo nome**, quello del profilo, e sta in fondo: in una chat «tu» è chi
  legge. Senza un nome, o se un altro del gruppo ha lo stesso, è «Io».
- **Dove non si può condividere** il bottone è «Copia il riepilogo», già prima del tocco.
  L'esito prende il posto della frase sotto. Chiudere il foglio del telefono non è un errore.
- **A viaggio chiuso c'è ancora**: è quando serve di più.

### Una spesa senza rete (#309, #351)

Senza rete Seichi non mostra soldi: un numero vecchio passerebbe per attuale. Si può solo annotare.

- **«Sei offline»** è composta come il benvenuto, con «Annota una spesa» in fondo e sotto «Torna alla
  home».
- **Il pannello** ha un passo solo: la cifra col tastierino e la nota. Il sottotitolo dice «Resta solo
  su questo telefono».
- **Con un viaggio aperto** in cima si sceglie «Nel viaggio» o «Fuori dal viaggio». Nei giorni del viaggio
  si parte dal primo, prima e dopo dal secondo. Nel viaggio ci sono le sue valute con «Altra valuta», che
  trova la valuta dal paese anche lì; fuori, e senza un viaggio aperto, solo quella dei conti.
- **Su un telefono basso** i tasti si stringono fino a 44 e l'etichetta «Nota» passa nel segnaposto: il
  bottone resta in vista.
- **Dopo**, la pagina dice «1 spesa annotata», e nient'altro: si apre senza PIN.
- **Tornata la rete** la home ha in cima «3 spese da confermare», tutte; la pagina del viaggio solo quelle
  annotate in un viaggio ancora aperto. Una sola si apre subito, già compilata, con «annotata oggi alle
  13:42»; più d'una passano dall'elenco «Da confermare», che in home le divide in «Nel viaggio» e «Fuori
  dal viaggio». Con «Indietro» o eliminandola si torna all'elenco.
- **Una spesa del viaggio** si conferma in «Nuova spesa», dal secondo passo. **Una fuori** in «Nuovo
  movimento», dai dettagli, senza «Ripeti». Annotata in un'altra valuta (il viaggio intanto si è chiuso)
  l'importo resta da scrivere, e una riga dice quanto c'era. «Elimina annotazione» sta sotto il bottone
  che salva.
- **Se la rete cade con l'app aperta**, un avviso in cima lo dice, spiega che ciò che si salva aspetta
  e si perde chiudendo, e porta allo stesso pannello.

### Le tappe (#319)

- **L'elenco**, in ordine di data: il numero, il posto, le date, dove si dorme, quante notti;
  fra l'una e l'altra una fila di punti e come ci si arriva. Quella di oggi ha il numero pieno
  e dice «notte 3 di 5».
- **Il mezzo** (#326): in «Come ci arrivi» si sceglie treno, aereo, autobus, auto, traghetto, a
  piedi, o niente; la sua icona sta sulla fila di punti.
- **Fuori dal viaggio si segnala**, sotto la tappa: «Finisce 2 giorni dopo il viaggio». Neutro,
  con l'icona: non è un errore.
- **Una tappa** è un pannello che si legge: «Apri in Google Maps», dove si dorme, come ci si
  arriva, le note, e «Registra la spesa dell'alloggio», che apre la spesa con nome e data già
  scritti. «Modifica» la rende da scrivere.
- **Una tappa nuova** ha le date già proposte, e una frase che dice da dove vengono.
- **Vuoto**: «Dove si va?», «Aggiungi la prima tappa» e, sotto, «Aggiungi un volo».

### I posti da vedere (#378)

> Prototipo approvato da Jomar il 2026-12-28, alla quarta versione. Il riferimento che ha dato è Stippl.

- **Ci si arriva dalla tappa**: nel suo pannello la riga «Da vedere», col conto, apre la pagina di quella
  città. Nell'elenco delle tappe il conto sta sotto l'alloggio: «4 posti da vedere», poi «3 visti su 7».
- **La pagina è la strada delle tappe, un giorno alla volta**: il sasso col numero del giorno, il giorno della
  settimana, la data, e sotto cosa succede («Si arriva», «Nara in giornata», «Si parte»). I numeri ripartono
  da 1 in ogni città. Sotto ogni giorno i suoi posti, un cerchietto l'uno, con la nota e l'ora. La strada
  finisce nella città dopo.
- **Da decidere** sta in cima prima di partire: si scrive un posto dopo l'altro, e il giorno si sceglie
  quando si vuole. In viaggio conta la giornata, e scende sotto i giorni appena uno ha un posto.
- **Un giorno** è un pannello: i suoi posti, il campo per scriverne altri, e quelli da decidere, che con un
  tocco finiscono lì.
- **Un posto** è un pannello che si legge: «Apri in Google Maps», la nota, e «Che giorno», un calendario coi
  soli giorni in cui si è lì. «Modifica» per il nome, l'ora e la nota; l'ora è facoltativa.
- **«Riordina»** mette i giorni e i posti in un elenco solo: un posto prende il giorno che ha sopra, e mentre
  lo si tiene quel giorno dice «lascialo qui».
- **In viaggio** i posti fino a oggi hanno una casella. Quelli visti nei giorni passati tornano un
  cerchietto, pieno, che si può ancora toccare.
- **Una gita** ha un giorno solo: niente «Da decidere», niente calendario.
- **A viaggio chiuso** si legge: solo i giorni in cui c'è qualcosa, e in fondo «Senza un giorno».

**Sulla mappa** (prototipo approvato il 2026-12-29):

- **La pagina di una città ha la sua mappa**, in cima sul telefono e accanto sul computer, appena un posto ha un
  punto. Prima c'è una riga, «Metti i posti sulla mappa». Sotto la card si dice chi manca, con «Cercali».
- **Un posto è un cerchietto**, più piccolo di un numero e senza numero: vuoto da vedere, grigio e pieno già
  visto, grande e scuro quello scelto.
- **Il punto si cerca**: il nome parte da solo, e fra quelli trovati, al massimo cinque, si sceglie toccando la
  riga o il segno. Ognuno dice che cos'è e dove, «Museo · Mitaka». Si cerca ancora con Invio, mai mentre si
  scrive. Quelli che mancano vengono uno alla volta, «2 di 3», con «Salta».
- **Un giorno mostra la sua strada**: i suoi posti uniti da una fila di punti, nell'ordine in cui si vedono, e gli
  altri spenti. Si tocca solo un giorno che ha qualcosa da mostrare; in viaggio si comincia da oggi.
- **Dalla mappa del viaggio** ci si entra da «Da vedere», nel pannello di una tappa, o avvicinandosi: i numeri
  lasciano il posto ai cerchietti. Indietro torna al viaggio, e poi alla pagina.
- **Dal pannello di un posto** «Vedi sulla mappa», o «Metti sulla mappa». Una città scritta senza sceglierla non sa
  dove cercare, e la sua pagina dice come rimediare.

### I voli e gli scali (#340)

> Mockup approvato da Jomar il 2026-12-24, con una sua correzione: nei giorni di volo prima il
> budget, poi le tappe.

- **Nell'elenco delle tappe**, nella stessa strada: un aereo al posto del numero, «Roma → Helsinki», il
  giorno, gli orari e il numero. Fra due voli un cerchietto e «Scalo di 2 h 35 min». Le tappe restano
  numerate da 1: un volo non sposta i numeri.
- **Il conto**, sotto il titolo: «3 tappe · 4 voli · 2 scali». Ciò che non c'è non si conta.
- **Nella pagina del viaggio** si vedono i voli da prendere fino alla prossima tappa; un volo atterrato
  se ne va. Quello di adesso è pieno e dice «Oggi», poi «In volo» e a destra «arriva 13:40». Lo decide
  l'ora del telefono.
- **Nei giorni di volo** la sezione sale subito sotto il vetro, prima di promemoria, contanti e
  «Aggiungi spesa»: in aeroporto si cercano orario e numero. Gli altri giorni resta al suo posto.
  L'intestazione conta i giorni che mancano al primo volo, e quel giorno dice «Si parte oggi».
- **Un volo** è un pannello che si legge: le due ore, grandi, coi posti e i giorni; lo scalo prima e quello
  dopo, che portano all'altro volo; «Stato del volo», che cerca il numero su Google; le note.
- **Un volo nuovo**: da dove, quando e a che ora, dove, l'arrivo, numero e note. A campo vuoto si scelgono
  i posti del viaggio. Il giorno d'arrivo si propone scritta l'ora; sotto la partenza si legge lo scalo, o
  che il volo parte prima che arrivi l'altro.
- **«Salva e aggiungi il volo dopo»** c'è finché non si è arrivati a una tappa o a casa: una coincidenza
  si scrive di fila, nello stesso pannello.
- **Sulla mappa** ogni volo ha il suo arco: sotto, in «La mappa».

### Riordinare (#345)

> Mockup approvato da Jomar il 2026-12-24.

- **«Riordina»**, in cima alla pagina Tappe, apre l'elenco delle sole tappe: il numero, il posto, i giorni, le
  notti e la maniglia. Una gita sta sotto la sua città e va con lei. Con una tappa sola il bottone non c'è.
- **Mentre si trascina** i numeri e i giorni sono già quelli nuovi, e accanto si legge com'erano: «era 13–16
  nov». Ogni tappa tiene le sue notti, e i giorni liberi restano dove sono.
- **Lasciandola** compare sotto l'elenco ciò che può non valere più: «Per Osaka e Kyoto controlla l'alloggio e
  come ci arrivi. I voli non si spostano.» «Salva l'ordine» le scrive tutte insieme, o nessuna.
- **Le cose da ricordare e i regali** si trascinano nella lista dove stanno, e l'ordine si salva al rilascio.
  Dall'andata al ritorno un regalo si sposta dal suo pannello, non trascinandolo.
- **Con la tastiera** si fa con le frecce, sulla maniglia. A viaggio chiuso, o con una riga sola, la maniglia
  non c'è.

### La mappa (#320)

- **In cima alla pagina delle tappe**, con i numeri; l'attribuzione resta visibile. Senza mappa
  la pagina comincia dall'elenco e non manca niente: una riga dice perché manca, con «Riprova» se
  serve a qualcosa.
- **Sul telefono** la card è una figura, e toccandola si apre a tutto schermo. **Sul computer** la
  mappa sta accanto all'elenco e si usa lì: una riga dell'elenco sceglie la tappa sulla mappa.
- **Da 640 px in su**, e su un telefono steso, il pannello è un riquadro in un angolo: le tappe stanno
  sopra o di fianco, dove c'è più posto.
- **«Dove»** propone i posti mentre si scrive, col paese. In fondo c'è sempre «Usa «…» così com'è»:
  la tappa resta nell'elenco e non sulla mappa. L'elenco lo dice solo se le altre sulla mappa ci sono.
- **A tutto schermo** la mappa ha due scelte, come Google Maps, e sono distinte:
  - **Tipo di mappa**, dal bottone dei livelli: Mappa, Satellite, Rilievo, Trasporti.
    Resta quello scelto, anche la volta dopo. Se le foto o il rilievo non rispondono resta la mappa
    semplice, e lo si dice. I trasporti si vedono da vicino, e lo si dice.
  - **Come ti sposti**, toccando una tappa: Mezzi, Auto, A piedi, dalla tappa
    precedente. Si parte dal mezzo scritto nella tappa (treno e autobus → Mezzi, auto → Auto, a
    piedi → A piedi). «Indicazioni in Google Maps» apre il percorso là: Seichi non calcola strade
    né orari.
- **Un bottone «3D»** la inclina, col rilievo. Spento a ogni apertura (D30). C'è quando la mappa è
  arrivata; se il rilievo non risponde si inclina lo stesso, e lo dice.
- **I voli** (#340) sono archi di puntini. Casa, uno scalo, un aeroporto altrove sono un **cerchietto** di
  12 px col nome, senza numero, che non si tocca; se l'aeroporto è nella città di una tappa l'arco finisce
  sul suo numero. **Si inquadrano sempre le tappe**, come senza voli: le strade verso casa escono dal bordo. A
  tutto schermo il pannello comincia dal conto, «3 tappe · 4 voli · 2 scali».
- **Sul computer un volo si sceglie dall'elenco**, come una tappa: la mappa inquadra il suo viaggio, coi voli
  uniti da scali, e nasconde il resto. Il pannello dice «Roma → Helsinki», «2 novembre, 10:35–14:55 · AY1762»
  e, sotto un filo, «Scalo di 2 h 35 min, poi AY73 per Tokyo.»; la freccia apre il volo. Toccato ancora,
  l'aereo riparte. Un volo di cui la mappa non sa un posto apre il suo pannello, e così fa sempre il telefono.

## 4. L'elenco, e gli ingressi

- **Viaggi**: in corso sopra, chiusi sotto. Ogni riga: nome, date, quanto resta da spendere
  (o quanto si è speso, senza budget). Vuoto: una frase e «Nuovo viaggio».
- **Nuovo viaggio**: dove, date, budget, chi viene (solo un nome, nessun account; io ci sono
  già), valuta. Nessun conto da scegliere.
- **«Scegli la valuta»** (#344), dal viaggio, da «Altra valuta» e dal cambio di contanti: si
  cerca per paese, per nome o per sigla. Ogni riga dice la valuta, i paesi dove è la moneta e la
  sigla; cercando un paese, la riga mostra quello trovato. A campo vuoto «In questo viaggio»
  e «Tutte». L'altezza non cambia coi risultati.
  - Una valuta con tre decimali non si può scegliere, e cercandola si legge quale e perché;
    così la propria nel cambio di contanti.
- **Sul computer**: voce nella barra laterale; il viaggio prende tutta la larghezza, in due
  colonne: a sinistra i soldi e i promemoria, a destra le spese. Non sta accanto all'elenco
  (D21): la pagina ha molto contenuto, e di viaggi in corso ce n'è quasi sempre uno.
- **Sul telefono** la barra in basso è piena. A viaggio in corso la home ha una
  riga con la mia posizione e «Aggiungi spesa». Da `/conti` una sezione «Viaggi»,
  sempre.

## 5. Stati

- **Lettura fallita**: `LoadError`, mai la schermata vuota.
- **Salvataggio lento o fallito**: il pannello resta aperto con tutto ciò che è
  stato scritto, e lo dice.
- **Viaggio chiuso**: si legge, non si scrive; «Riapri» in fondo.
- **Senza rete**: si annota (§ 3), e l'app non finge di aver salvato.

## 6. Parole

| si dice | non si dice | perché |
|---|---|---|
| la tua parte | quota, share | è così che se ne parla a tavola |
| ti devono / devi al gruppo | saldo, credito, debito | «Saldo» nell'app è un'altra cosa |
| rimborso | entrata | non è un guadagno |
| il cambio vero | tasso effettivo | lo capisce chi esce da un'agenzia |
| puoi ancora spendere | disponibile, residuo | «Disponibile» nell'app è del mese |
| speso in tutto | spese | «Spese» nell'app è la mia parte |
| importi diversi | quote personalizzate | dice che cosa si scrive |
| siete pari | saldato | si legge senza sapere di contabilità |
| annotata, da confermare | bozza, in sospeso | dice che non è ancora una spesa, e cosa resta da fare |
| Spese (la mia parte) | spese totali | regola del glossario |
| posto, da vedere | attività, attrazione, tappa | è quello che si dice; una tappa è dove si dorme |
| volo, scalo | tratta, connessione, stopover | è la parola del biglietto; uno scalo non è una tappa |

L'inglese nasce insieme all'italiano. I nomi dei partecipanti entrano in frasi
senza articolo né accordo («Pagato da Anna»).

## 7. Dati per i mockup

Un importo estero ha il codice davanti («JPY 10.200»), come il simbolo in
`formatMoney()`.

«Giappone», 3–16 novembre, valuta yen, carta a 1 € = 170 JPY, partecipanti Tu, Anna, Marco.
Le cinque spese e tutti i totali sono nel «caso di prova» di `modello.md`, § 2:
gruppo € 740,00, la tua parte € 260,00, **devi al gruppo € 150,00**. Viaggio
chiuso: «Lisbona», 2–5 maggio, pari.

Importi diversi, per la stessa cena: Tu 2.550, Anna 5.100, Marco 2.550 JPY, cioè
€ 15,00, € 30,00 e € 15,00. Il budget è 900,00: al 5 novembre spesi 260,00, ne
restano 640,00, cioè € 53,33 al giorno per 12 giorni. Le tappe: Tokyo 3–8, Kyoto 8–13, Osaka 13–16.

I contanti: 200,00 € dati per 32.000 JPY; dopo una spesa da 8.000 JPY restano
24.000 JPY, cioè € 150,00. Per la seconda valuta, uno scalo in Cina: un pranzo da
120,00 CNY, € 16,00.

## 8. Le tavole da consegnare

| # | pagina | larghezza | tema | stato |
|---|---|---|---|---|
| 1 | il viaggio | telefono 414 | chiaro | i dati del § 7 |
| 2 | il viaggio | telefono 414 | scuro | come la 1 |
| 3 | nuova spesa, importo | telefono 414 | chiaro | 10.200 JPY, € 60,00 sotto |
| 4 | nuova spesa, **A** | telefono 414 | chiaro | paga Tu, in tre |
| 5 | nuova spesa, **B** | telefono 414 | chiaro | come la 4 |
| 6 | rimborso | telefono 414 | chiaro | Tu → Anna, € 150,00 |
| 7 | elenco | telefono 414 | chiaro | Giappone in corso, Lisbona chiuso |
| 8 | elenco | telefono 414 | chiaro | nessun viaggio |
| 9 | home | telefono 414 | chiaro | la riga del viaggio in corso |
| 10 | Conti | telefono 414 | chiaro | la sezione «Viaggi» |
| 11 | il viaggio | computer 1440 | chiaro | accanto all'elenco |
| 12 | ho cambiato dei soldi | telefono 414 | chiaro | 200,00 € per 32.000 JPY |
| 13 | il viaggio | telefono 414 | chiaro | con i contanti rimasti e la spesa in CNY |
| 14 | nuovo viaggio | telefono 414 | chiaro | con il conto nuovo da cui si paga |
| 15 | budget | telefono 414 | chiaro | prima di partire |
| 16 | budget | telefono 414 | chiaro | in viaggio, il 5 novembre |
| 17 | budget, una voce | telefono 414 | chiaro | al giorno |
| 18 | nuova spesa, **A** | telefono 414 | chiaro | importi diversi, tutto assegnato |
| 19 | nuova spesa, **B** | telefono 414 | chiaro | importi diversi, ne manca un pezzo |
| 20 | tappe | telefono 414 | chiaro | con la mappa e le cose da fare |
| 21 | una tappa | telefono 414 | chiaro | Kyoto |
| 22 | la mappa a tutto schermo | telefono 414 | chiaro | Kyoto scelta, «Mezzi» |
| 23 | il tipo di mappa | telefono 414 | chiaro | Satellite |
| 24 | il tipo di mappa | telefono 414 | chiaro | Trasporti |

## 9. I controlli, con la risposta

- **Con quante mosse si registra la cena pagata da me per tre?** Aperto il
  pannello, due oltre all'importo: «Continua» e «Salva spesa». Vale se la categoria
  proposta è quella giusta (l'ultima usata nel viaggio); se no sono due in più.
- **Si capisce se devo o se mi devono, senza un colore?** Sì: lo dicono le parole
  sopra la cifra, che resta neutra.
- **L'importo intero e la mia parte si confondono?** Non nel viaggio: a destra la mia parte e sotto «di JPY 10.200». In Movimenti sì, un po': vedi sotto.
- **Si capisce che il cambio dei contanti lo decide la ricevuta?** Sì: si scrivono
  due importi, e il cambio compare sotto come risultato, senza un campo.
- **Un nome lungo e sei cifre in valuta stanno sulla riga?** Nella lista sì, il
  titolo si tronca. Sul tastierino a 76 px no: oltre le cinque cifre la cifra deve
  rimpicciolirsi.

**In Movimenti** (deciso il 2026-12-22, dalla tavola 9). Una spesa di gruppo pagata
da me scrive due movimenti (`modello.md`, § 2): il trasferimento intero e la mia
parte. Su tutti i conti si mostra solo la mia parte, «Musei − € 20,00»; guardando il
conto da cui ho pagato si vedono i € 40,00 usciti da lì, o il suo saldo non si
spiegherebbe. Se non partecipo la mia parte non c'è, e il trasferimento si mostra.
