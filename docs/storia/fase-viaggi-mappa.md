# Viaggi, la mappa delle tappe — #320

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

La mappa piatta. Il 3D è un pezzo suo, dopo. Il progetto e le misure sono in
`docs/design/schede/viaggi.md` § 3 e `docs/design/schede/viaggi-movimento.md` § 4, dal prototipo
approvato il 2026-12-23.

### Da dove viene la mappa

| pezzo | chi | condizioni lette il 2026-12-23 |
|---|---|---|
| libreria | MapLibre GL JS | BSD, nessun account |
| strade, nomi, ferrovie | OpenFreeMap (dati OpenStreetMap, schema OpenMapTiles) | senza chiave né tetto; attribuzione obbligatoria; nessuna garanzia |
| foto e rilievo | Mapterhorn | senza chiave; attribuzione |
| cercare un posto | Open-Meteo Geocoding (dati GeoNames) | senza chiave; 10.000 richieste al giorno; solo uso non commerciale (un'app privata senza abbonamenti né pubblicità lo è); attribuzione; registri per 90 giorni |

- **Open-Meteo al posto di Photon**, che era nel progetto. Photon non parla italiano («Parigi» e
  «Seul» non davano la città), e dopo una quindicina di richieste ha cominciato a rispondere 503.
  Il limite di Open-Meteo: non conosce le regioni («Sardegna»). Si scrive lo stesso, e la tappa resta
  nell'elenco; oppure si sceglie una città.
- **Il punto si sceglie, non si indovina.** Il nome da solo non basta: «Osaka» è anche un paese della
  Virginia. Per questo le tappe che c'erano già non ne hanno uno, e l'elenco lo dice.
- **Restano buone le parole e basta** («Casa di Anna»): la tappa sta nell'elenco e non sulla mappa.
  Cambiare il testo di un posto scelto toglie il punto, o resterebbe quello di prima.

### Cosa esce da Seichi

Ai server delle mappe si chiedono riquadri: vedono la zona che si guarda e l'indirizzo IP. A
Open-Meteo arriva il testo del campo «Dove», mentre lo si scrive. Mai il nome del viaggio, le date,
le persone, l'alloggio o un importo; niente cookie, e mai l'indirizzo della pagina. Le foto satellitari le
chiede un'immagine, che porta il dominio di Seichi: lo stesso che un browser manda già come `Origin`. Lo
prova uno scenario che legge ogni richiesta. A Google Maps si va solo toccando un comando.

### Le decisioni sul codice

- **La mappa è una sola** e cambia posto (`TripMapStage`): passa dalla card allo schermo intero con il
  suo fondo già disegnato. Con due mappe, aprendola, si sarebbe vista ricaricare; e iOS concede pochi
  contesti WebGL.
- **I numeri, la strada e i nomi li disegna Seichi**, sopra il fondo. Compaiono prima della mappa,
  restano se la mappa non arriva, sono bottoni veri per la tastiera e i lettori di schermo, e seguono
  i temi. Si spostano nell'evento che la libreria manda quando ha disegnato: con i suoi `Marker`
  restavano un fotogramma indietro.
- **MapLibre sta dietro un'interfaccia piccola** (`lib/map-gl.ts`), scaricata solo aprendo una mappa. I
  255 KB compressi, più i 142 del worker, non stanno in nessun'altra pagina.
- **La camera la muove un orologio nostro**, non `flyTo()`: è ciò che permette di fermarsi a metà. È
  l'eccezione alla regola sui cicli `requestAnimationFrame`: la camera di una mappa non è un `transform`.
- **Il foglio di stile della libreria non si carica**: sono 70 KB di comandi che qui non ci sono.
- **Fuori dal precache della PWA.** Un megabyte che ogni telefono avrebbe riscaricato a ogni versione,
  e che offline non serve: i riquadri vengono dalla rete. `build-sw.mjs` la riconosce da ciò che
  contiene e ferma la build se non la trova più; l'audit ha un tetto per voce, che vale per la prossima
  cosa pesante.
- **Senza WebGL non si scarica niente**: lo si chiede prima, anche nello scheletro, e l'avviso non ha
  «Riprova».
- **Il tipo di mappa resta sul dispositivo** (`localStorage`), come si fa con una preferenza che non
  riguarda i soldi. Se le foto o il rilievo non rispondono resta la mappa semplice, e lo dice.
- **«Come ti sposti» parte dal mezzo della tappa**: treno e autobus → Mezzi, auto → Auto, a piedi → A
  piedi.
- **Sul computer l'elenco sceglie sulla mappa** invece di aprire il pannello, che si apre dalla mappa:
  accanto a una mappa si vuole vedere dov'è.
- **Ogni tratta passa dalla parte più corta del mondo**: Tokyo → Los Angeles attraversa il Pacifico. Un
  giro completo finisce un mondo più in là, e la città di partenza si vede due volte.

Diverso dalle tavole:

- il pannello in basso non ha la maniglia, perché non si trascina; e da 640 px di larghezza (un tablet,
  un telefono steso) è un riquadro in un angolo, o coprirebbe quasi tutta la mappa;
- «Nessuna tappa è sulla mappa», con come fare: è lo stato di chi ha scritto le tappe prima della mappa;
- «Sulla mappa: Giappone.» invece di «In Giappone», che per altri paesi vorrebbe un'altra preposizione;
- sotto «Trasporti», «Avvicinati per vedere le linee»: a misura di viaggio quei dati non ci sono, e la
  mappa è uguale a quella semplice.

### Trovato collaudando

- **Il primo tocco dopo la ricerca andava a vuoto.** Con i posti aperti sotto «Dove», toccando «Dal»
  l'elenco si chiudeva quando il campo perdeva il fuoco, cioè prima che il tocco arrivasse: la pagina
  saliva e sotto il dito c'era altro. L'elenco ora si chiude dopo il clic. L'ha trovato uno scenario
  delle tappe, che c'era già.
- **I nomi della mappa finivano sotto i numeri**, solo alla prima apertura. Lo spazio dei numeri è
  un'immagine trasparente che la libreria chiede quando le serve; data con l'evento
  `styleimagemissing` arriva quando il riquadro è già composto. Va data con
  `setMissingStyleImageResolver()`.
- **Un numero fuori schermo che riceve il fuoco faceva scorrere la mappa dentro sé stessa**: `overflow:
  hidden` è ancora un contenitore che scorre, `clip` no. E la mappa ora ci si sposta.
- **Le parole tenui sul fondo di una voce scelta** stavano a 4,37:1 sul chiaro e a 3,7 sulla voce attiva.
- `next-env.d.ts` nasce con la build ed è fuori da git: le immagini importate non avevano un tipo in
  CI, che controlla i tipi prima. Da qui `types/images.d.ts`.

### Trovato dalla revisione

Tre letture indipendenti, l'ultima sulle correzioni delle prime due, e la mappa messa in difficoltà
apposta: rete lenta, scheda grafica tolta, finestra che cambia misura.

- **I numeri erano trasparenti finché la mappa non arrivava**, cioè nei secondi per cui esistono. Stanno
  nel contenitore della tela, e la trasparenza era sul contenitore. `toBeVisible()` li diceva visibili:
  gli scenari ora moltiplicano le opacità di tutti gli antenati.
- **Senza più la scheda grafica** (iOS la toglie alle app in secondo piano) restava un mare vuoto con i
  numeri fermi. Ora li sposta la scena; quando la scheda torna si rifà la mappa di adesso, e non quella di
  quando si è persa; se non torna entro 12 secondi è una mappa che non risponde. I 12 secondi ripartono
  tornando da un'altra app: scadevano in secondo piano, e si dava per guasta una mappa che stava tornando.
- **Lo schermo intero si riapriva da solo** dopo aver allargato e ristretto la finestra, o tolto l'ultima
  tappa con un punto. Chi lo smontava non era chi lo aveva aperto, e lo stato diceva ancora «aperto».
- **Un guasto a tutto schermo non offriva «Riprova»**, e sul computer le foto mute non si dicevano se il
  pannello dei tipi era chiuso.
- **La tappa già scelta non si ritrovava** dopo aver trascinato la mappa: sceglierla di nuovo non
  cambiava niente. E due tocchi svelti su un numero ingrandivano la mappa altrove.
- **Il numero di oggi passava sopra il pannello**: sta sopra gli altri, e la scena non era un contesto di
  impilamento.
- **La mappa e il suo avviso si danno il cambio, e chi se ne va porta via il fuoco e la scelta.** Se
  «Riprova» falliva ancora, o uscendo da uno schermo intero guasto, la tastiera ripartiva dall'inizio
  della pagina; e dopo «Riprova» il numero scelto tornava piccolo. Il fuoco adesso passa a chi resta, con
  una regola sola in `TripMap`.
- **Un dito che fermava un volo lasciava l'anello invisibile**: le animazioni che lo accompagnano
  andavano avanti senza di lui. Ora finiscono con lui.
- **La ricerca proponeva i posti della parola di prima**, mentre aspettava quelli nuovi; con una rete
  muta aspettava per sempre (ora 8 secondi, poi lo dice); e se la risposta arrivava col dito giù, al
  rilascio sotto il dito c'era un altro posto. Una voce ora è il suo posto e non la sua riga, anche per
  l'evidenza delle frecce.
- **I tipi di posto si riconoscevano dall'inizio del codice**: `MT`, un monte, prendeva anche `MTRO`, una
  fermata. L'elenco adesso è esatto.

**Le controprove hanno trovato ciò che le letture non avevano visto.** Una rottura che non faceva cadere
niente era una riga superflua. Un'altra non cadeva perché l'animazione dell'anello, che va con l'orologio
del documento, sotto carico finiva da sola prima del controllo. E due scenari che cadevano a caso avevano
ragione: la tela nasceva sfumando via, e la riga evidenziata si perdeva all'arrivo della risposta.

### Trovato dall'anteprima di Vercel

**La build cadeva solo lì, con la CI verde.** Per tenere la mappa fuori dal precache la si cerca fra i
chunk, e se non c'è la build si ferma. Su Vercel però Next li scrive in `static/immutable/`, perché glielo
chiede l'adattatore di Vercel, e la ricerca guardava in `static/chunks/`. Il controllo ha fatto il suo
mestiere: senza, un megabyte di mappa sarebbe finito su ogni telefono. Ma nessuna prova poteva vederlo,
perché nessuna costruiva l'app come in produzione. Ora la build dei test usa un adattatore che accende la
stessa opzione (`scripts/e2e-adapter.mjs`), e la suite intera gira su quella disposizione.

### Trovato dopo il rilascio

Provando la mappa in produzione:

- **Con la tastiera, un numero molto più a sud faceva sparire i comandi.** Il contenitore dello schermo
  intero era `overflow: hidden`, che per il browser scorre ancora, e sotto il pannello c'è una coda alta
  una schermata, il fondo che ne copre il movimento: portare in vista il numero scopriva quella. È il
  difetto già corretto nella scena, rimasto nel contenitore che la tiene. Ora è `clip` anche lui.
- **«Niente `referer`» non era vero per le foto**: la libreria le chiede con un'immagine, che non prende
  `referrerPolicy`. Usciva il solo dominio, ma lo scenario guardava la mappa semplice e diceva di no per
  tutte. Ora sceglie anche Satellite.

Da una lettura indipendente di ciò che nessuno aveva ancora riletto:

- **Senza WebGL lo scheletro scaricava la libreria lo stesso**: a chiedersi se serve era solo la
  pagina. Lo scenario apriva le tappe dal loro indirizzo, e lo scheletro con la mappa si vede solo
  arrivando dal viaggio.
- **Un Indietro andava a vuoto**, girando un tablet con una tappa aperta sopra la mappa: lo schermo intero
  se ne va da sotto, e la sua voce nella cronologia resta in mezzo. Si può togliere solo quando quella
  sopra non c'è più, e dopo un gesto `useCloseOnBack` non guardava. Ora riconta a ogni chiusura.
- **Tornando da un'altra app la ricerca poteva dare la colpa alla rete**: in secondo piano il tempo passa e
  non arriva niente. Era già corretto nella mappa e non nella ricerca, che adesso si rifà da sola.

### Collaudo

- `lib/trip-map.test.ts` (proiezione, inquadrature, percorsi, nomi), `lib/places.test.ts`,
  `lib/map-style.test.ts`, che passa lo stile al validatore della libreria.
- `supabase/tests/tappe.test.sql`: mezzo punto, punti fuori scala, paese senza punto.
- `tests/e2e/viaggi-mappa.spec.ts` e `viaggi-mappa-movimento.spec.ts`, con le controprove in testa.
- **I servizi esterni sono finti per tutta la suite** (`support/maps.ts`), con riquadri vuoti: una prova
  non deve dipendere dalla rete né pesare su server gratuiti di altri. Che le mappe vere si vedano si
  controlla guardando: telefono a 375 e 414, steso, tablet a 810 e 1024, computer a 1280, 1440 e 2560, nei
  due temi e nelle due lingue.
- **«Riprova» riscarica davvero la libreria**: Turbopack ritenta da sé una volta un pezzo che manca, poi se
  lo dimentica. Uno scenario che fa fallire lo scaricamento aspetta due rifiuti per pezzo prima di toccare.
