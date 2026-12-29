# Scheda — Le tappe e la mappa, in movimento

> #326 (le tappe) e #320 (la mappa e il 3D), parte di #303. Completa `viaggi.md`; le regole
> generali sono in `movimento.md`, che qui ha un'eccezione (D29 nella v2).
> **Il prototipo «Le tappe, in movimento», su Claude, è approvato da Jomar il 2026-12-23**: undici
> momenti, col rallentatore e il movimento ridotto. Il § 1 dice cosa ha scelto; le misure vengono
> dal sorgente del prototipo, e i dettagli che lì non si vedono sono proposte di questa scheda.
> Non è mai stato provato su un telefono vero.
> Il viaggio del prototipo: Tokyo, Kyoto, Osaka; per il cambio di paese Tokyo, Kyoto,
> Fukuoka, Seul.

---

## 1. Cosa ha deciso Jomar

| domanda | risposta |
|---|---|
| Come si muovono le tappe | i momenti del § 3, tutti |
| Il cambio di città o di paese | con un **treno** o un **aereo** che fa la strada, soprattutto da una tappa all'altra sulla mappa |
| Può partire da solo? | **sì, una volta**, il giorno in cui si arriva |
| Il 3D | sì, **dietro un bottone «3D»**: la mappa si apre sempre piatta |

## 2. Il mezzo

Si sceglie in **«Come ci arrivi»**, sopra il testo libero: sei comandi tondi da 44 px, solo
icona. Quello scelto si allarga e mostra il nome; ritoccarlo lo toglie. Su un telefono stretto la
riga scorre.

| valore | si legge | icona Lucide |
|---|---|---|
| `treno` | In treno | `train-front` |
| `aereo` | In aereo | `plane` |
| `autobus` | In autobus | `bus-front` |
| `auto` | In auto | `car` |
| `traghetto` | In traghetto | `ship` |
| `piedi` | A piedi | `footprints` |
| NULL | niente | nessuna |

- **Non si indovina.** Dal testo libero il mezzo non si ricava, e senza la mappa Seichi non sa se
  si cambia paese. NULL vuol dire «non detto».
- **Nell'elenco** l'icona sta sulla strada di punti fra due tappe, che le lascia un vuoto di 24 px e
  si allunga di 7 verso i due numeri, o ne resterebbero due punti. Accanto, mezzo e testo: «In treno ·
  la mattina». Solo il mezzo: «In treno». Solo il testo: com'è scritto, e la strada resta intera.
- **Nel database** è una colonna di `trip_stops` (`modello.md`, § 8).

## 3. Le tappe (#326)

Le curve: **E** è quella di chi entra, `cubic-bezier(.23, 1, .32, 1)`; **D** di ciò che si disegna,
`cubic-bezier(.65, 0, .35, 1)`; **V** di chi viaggia, `cubic-bezier(.5, 0, .4, 1)`, nuova. I tempi
sono in millisecondi.

### Una tappa nuova

Il foglio scende, e 200 dopo:

1. le tappe sotto fanno posto, 440 E, e la cifra del loro numero gira, 420 E;
2. la strada scende fino alla nuova, 420 D, dopo 180; icona e testo compaiono a 280;
3. il pennello chiude il cerchio del numero, 520 D, dopo 480; il testo entra a 620;
4. la goccia si allarga dal numero, a 820.

**Un volo nuovo** (#340) fa lo stesso, tranne il punto 3: non ha un cerchio da chiudere, e il suo aereo
sale con le parole. I numeri delle tappe non girano: un volo non li sposta.

### Dal viaggio alle tappe

I numeri e i nomi delle due tappe già visibili vanno al loro posto, 460 E; il resto prende corpo in
260-280; fra le due scende la strada, 380 D, dopo 220. L'elenco c'è **al tocco**: la pagina del viaggio
conosce già le tappe, e lo scheletro le disegna prima che il server risponda.

Al ritorno 380 E, con Indietro del sistema. Con la freccia si passa dallo scheletro del viaggio, e i
numeri non volano verso una pagina che non c'è.

### Cambiano le date

Le tappe si scambiano di posto, 440 E, i numeri girano, 420 E, e la strada si ridisegna, 380 D,
dopo 240.

### Si riordina (#345)

Vale anche per i promemoria. La riga presa si alza sul posto: fondo pieno, 4 punti in più per parte, l'ombra.
Segue il dito, e dall'elenco esce al più di 8. Le altre le fanno posto, 200 E; vicino al bordo l'elenco
scorre di una riga ogni 200, finché se ne vede la fine. Lasciandola, ogni riga scivola al suo posto da dove si
vedeva, 200 E, e il foglio, se la nota lo allunga, sale insieme a loro.

### Si cambia città

1. L'inchiostro lascia il numero di ieri: si stringe a 0,36 in 240.
2. Dopo 200 il mezzo esce da quel numero, percorre la strada e rientra nel numero di oggi: 1150 V,
   1500 in aereo.
3. A 0,88 della corsa il numero di oggi si riempie, 420 E, e la goccia si allarga. Se si aspetta la
   fine, per un attimo non c'è né il mezzo né il pieno.

**Il mezzo nell'elenco.** Un disco d'inchiostro di 30 px con l'icona; esce crescendo da 0,35 nel
primo 10% e rientra nell'ultimo 5%. L'icona ferma sulla strada si spegne finché dura. L'**aereo**
non ha il disco: è la sagoma piena, girata nel senso della rotta, che si alza di 9 px a metà corsa
mentre l'ombra scende di altrettanto. Senza mezzo corre una goccia di 10 px.

**Quando parte da sola** (D29; Jomar ha scelto «una volta, il giorno in cui si arriva», il resto è
proposto qui):

- aprendo le tappe, se oggi è il **primo giorno** della tappa di oggi e ce n'è una prima di lei;
- da **dove si era ieri**: con una gita in mezzo si parte dalla città in cui si dormiva, non dalla
  gita. Se ieri non si era da nessuna parte, dalla tappa sopra;
- **una volta** per tappa e per telefono. Chi apre l'app il giorno dopo non la vede;
- le parole sono già quelle di oggi: aspetta solo il pieno del numero. L'indirizzo dove si dorme
  non attende un'animazione;
- comincia dopo 900, quando l'ingresso è finito; se i due numeri sono fuori schermo aspetta che ci
  arrivino, e dietro il blocco non parte;
- un tocco qualunque la fa finire subito.

## 4. La mappa (#320)

- **Si apre** crescendo dal suo riquadro, 520 E, senza che i punti saltino; torna in 400.
- **Fra due tappe vicine** il mezzo fa la strada e la mappa lo segue: 1500 V, 2000 in aereo. Lo zoom
  cala a metà, poco in treno (0,16) e molto in aereo (0,62). L'anello si apre alla partenza e si
  chiude sull'arrivo, dal 76%. Vale anche tornando indietro.
- **Fra due tappe lontane** nessun mezzo: la mappa vola, 620-760 E, e l'anello scivola.
- **Tutto l'itinerario**: il mezzo disegna la strada una tappa alla volta, 560-900 a tratta e 1300
  in aereo, con 90 di pausa; ogni numero risponde quando lo raggiunge. Se la mappa si deve spostare, i nomi
  arrivano al 60% dello spostamento, prima dei mezzi.
- **Coi voli** (#340) la mappa resta sulle tappe: il primo aereo entra dal bordo, l'ultimo esce. Di una strada
  si percorre solo la parte che si vede, 560-900, e una tutta fuori dallo schermo non prende tempo. Al bordo
  l'aereo è già grande: piccolo sembrerebbe appena decollato.
- **Un volo scelto** (computer): la mappa va sul suo viaggio, 620 E, e l'aereo fa la strada da lui in poi, 1300
  a tratta, passando dallo scalo.
- **La tratta in aereo** è un arco più curvo delle altre: 0,42 della distanza, contro 0,16.
- **Un tocco a metà** ferma tutto e riparte da dove si trova la mappa; ciò che accompagna il volo
  (l'anello, un numero che batte) arriva subito alla fine. Il secondo colpo di un doppio clic non conta.

### I posti da vedere (#378)

- **Dal viaggio a una città** la mappa scende, 1100, e a un posto, a un giorno o a una città vicina vola, 620 E.
- **Il cambio fra numeri e posti** segue lo zoom, da 8,2 a 9,2, e non un orologio: sotto le dita si può fermare a
  metà. Con loro sfuma la strada del viaggio.
- **Un posto nuovo sulla mappa**, o uno di quelli trovati, compare crescendo da 0,6, 240 E. Quello scelto si
  allarga di metà, 200. La strada di un giorno c'è appena lo si tocca, mentre la mappa ci va.
- **Aperta senza una card** da cui crescere, quando nessun posto ha ancora un punto, compare e basta, 200.

## 5. Il 3D (#320)

Un bottone «3D» dove la mappa si usa: a tutto schermo sul telefono, accanto all'elenco sul computer.
Spento all'apertura, ogni volta (D30).

### Cosa si vede

- **Accendendolo** la mappa si alza da dove si trova, 1000; spegnendolo si stende, 1000.
- **Dal mondo al viaggio, una tratta alla volta**, toccando «Mostra tutte le tappe»:
  1. il globo sta fermo 500, gira e si avvicina, 3600; il viaggio intero si guarda per 500. Se si parte da
     casa in aereo si scende invece sul primo volo, e il viaggio intero si vede solo alla fine;
  2. la mappa va su ogni tratta, 800-1700 secondo quanto è lontana, e il suo mezzo la percorre: 2200,
     2600 in aereo. La strada si disegna dietro di lui;
  3. si torna al viaggio intero, 1400.

  Di ogni tratta si vedono sempre i due capi, coi loro nomi e nessun altro: riempiono lo schermo anche
  se nel viaggio intero sono due puntini. Lo sguardo gira di 12° in tutto, e il nord resta in alto. Con
  tante tratte si accelera, per restare nei 15 secondi, fino a 0,6 dei tempi. Fra un volo e una strada in
  città la mappa ci mette quanto serve a non correre, anche più di 1700. **Richiesto durante il giro, si salta
  al viaggio intero.**
- **Un volo scelto** (computer) è lo stesso giro con le sole sue tratte, dallo sguardo in cui si è: niente globo.
- **In treno**: la mappa si avvicina, 1000 (1500 se deve andare lontano o girarsi molto), e segue un
  trenino di tre carrozze che escono dal numero e ci rientrano, 4200. All'arrivo si raddrizza un po', 900.
- **In aereo**: un aereo di carta si alza, vira e atterra, 3600. L'ombra resta a terra, legata a lui
  da un filo di punti.
- **In autobus** la stessa strada, con un autobus di carta. **In auto, in traghetto e a piedi** col disco
  della mappa piatta.
- **Fra due tappe lontane** nessun mezzo: la mappa ci vola inclinata, 1400.

Il dito trascina, gira e inclina la mappa. Un tocco a metà riparte da dove si è.

### L'inquadratura

| | treno | aereo |
|---|---|---|
| inclinazione in viaggio | 64° | 60° |
| inclinazione all'arrivo | 48° | 48° |
| sguardo rispetto alla rotta | +58°, che cala di 26° | +48°, che cala di 26° |
| zoom ai capi, e a metà (Tokyo – Kyoto, Fukuoka – Seul) | 7,5 → 7,25 | 6 → 5,35 |
| quota massima | a terra | 0,34 della distanza, esagerata apposta |

Lo zoom viene dalla lunghezza della tratta. Da lontano la mappa si inclina meno, e a misura di globo
per niente: inclinata, la Terra uscirebbe dallo schermo.

Il rilievo è alzato di 3 volte per un viaggio largo come un paese: con le altezze vere il Fuji non si
vede. Scende fino a 1,2 quando le tappe sono vicine (`reliefOf()`): a 3, nelle Alpi, le montagne
coprono le città. Intorno al globo c'è il colore del cielo e non quello del mare, o la Terra non si
stacca dallo sfondo.

### Con cosa è fatto

- **Globo, inclinazione e rilievo sono di MapLibre**, la libreria già scelta. Nessuna dipendenza in
  più. Le quote vengono da Mapterhorn, già scelto anche lui.
- **I mezzi di carta e la strada** stanno su una tela 2D sopra la mappa: poche facce piane, ordinate per
  profondità e schiarite secondo una luce fissa. Niente motore 3D, niente modelli da scaricare.
- Sul chiaro le facce hanno un contorno sottile: carta chiara su terra chiara si perde.

I conti stanno in `lib/trip-map-depth.ts`, il disegno in `components/UI/trip-map-canvas.ts`.

### Trappole già pagate

- **I numeri si spostano nello stesso fotogramma della strada**, dentro `render`. Con i `Marker` di
  MapLibre restavano un fotogramma indietro, e la strada si staccava da loro.
- **`map.transform` non esiste più** nella 6: ciò che sta dietro il globo si calcola (`see()`).
- **`setStyle()` toglie il rilievo**: sta nello stile, insieme al globo e al cielo.
- **La camera la muove un orologio nostro** con `jumpTo()` a ogni fotogramma, non `flyTo()`: è ciò
  che permette di fermarsi a metà e di ripartire da lì.
- **I punti della strada saltano i numeri** (18 px intorno), o ci passano sopra.
- **Il worker è un file a parte** (`setWorkerUrl()`): da servire dalla stessa origine, e da tenere
  fuori dalla cache di chi non apre la mappa.
- **Senza scheda grafica** (Playwright) un fotogramma dura centinaia di millisecondi: per
  fotografare un momento il tempo lo dà la prova, o le foto cadono a caso. E il disegno carica la
  macchina abbastanza da far cadere altri test.
- **`filter` sulla tela**, su Safari, non c'è: l'ombra morbida è quella (`shadowBlur`) di una forma
  disegnata fuori dalla tela.

### Quanto costa

Il rilievo si scarica solo accendendo il 3D: le misure sono in `docs/storia/fase-viaggi-mappa-3d.md`.
Senza WebGL il bottone non c'è, perché non c'è la mappa. La fluidità si giudica su un telefono vero.

## 6. Movimento ridotto

| cosa | con movimento ridotto |
|---|---|
| tappa nuova, date, ingresso | dissolvenza |
| riordinare | la riga segue il dito, che è il gesto; le altre cambiano posto di colpo |
| cambio di città | il numero giusto è già pieno: nessun mezzo |
| mappa, da una tappa all'altra | la mappa cambia di colpo, e sfuma |
| i posti da vedere | la mappa cambia di colpo; il cambio coi numeri resta, perché segue lo zoom |
| 3D | il bottone c'è: la mappa si inclina di colpo e sfuma, nessun viaggio e nessun globo che gira |

`flyTo()` e `easeTo()` non usano mai `essential`, che scavalca la preferenza.

## 7. In che ordine

1. **Il mezzo e le tappe in movimento** (#326): `components/UI/stops-motion.ts`, con le parti pure in
   `lib/stops-motion.ts`. La rotta (`routePoints()`, `headings()`) serve anche alla mappa.
2. **La mappa piatta** (#320), con i momenti del § 4.
3. **Il 3D** (#320), in una PR sua: la mappa piatta dev'essere già un prodotto finito.
