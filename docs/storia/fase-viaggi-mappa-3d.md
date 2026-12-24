# Viaggi, la mappa in 3D — #320

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

Il secondo pezzo della mappa, dopo quella piatta (`fase-viaggi-mappa`). Le misure e i momenti sono in
`docs/design/schede/viaggi-movimento.md` § 5, dal prototipo approvato il 2026-12-23. Nessuna dipendenza in
più: globo, inclinazione e rilievo sono di MapLibre, le quote di Mapterhorn, già scelti tutti e due.

### Come è diviso

| pezzo | cosa sa |
|---|---|
| `lib/trip-map-depth.ts` | i conti: da dove si guarda, come si segue un mezzo, il globo che scende, la strada a puntini, le facce del treno e dell'aereo. Senza DOM e senza libreria |
| `components/UI/trip-map-canvas.ts` | li dipinge su una tela, fra il mondo e i numeri |
| `components/UI/trip-map-stage.ts` | la scena di prima: la camera può essere inclinata, e i movimenti in corso restano uno alla volta |
| `lib/map-gl.ts`, `lib/map-style.ts` | il lato della libreria: globo, cielo, monti, gesti |

### Le decisioni

- **«Mostra tutte le tappe», col 3D acceso, parte dal globo.** Nel prototipo era un momento a sé, senza un
  posto nell'app. Accendere il 3D invece inclina la mappa da dove si trova: chi lo tocca guardando una
  città non vuole ripartire dal mondo.
- **Di carta sono il treno e l'aereo**, come nel prototipo. Con gli altri mezzi si fa la stessa strada, col
  disco della mappa piatta.
- **Il rilievo si alza meno da vicino**: 3 volte per un viaggio largo come un paese, 1,2 per tappe vicine. A
  3, fra Berna e Lucerna, le montagne coprivano i laghi e le città.
- **Intorno al globo c'è il cielo e non il mare.** Nel prototipo lo sfondo aveva il colore dell'oceano, e la
  Terra non si staccava: sembrava una mappa ritagliata. È l'unica cosa cambiata rispetto alle tavole.
- **Dove cade un punto lo dice la libreria**, che conosce i monti: un conto nostro sulla sfera li ignora, e la
  strada passerebbe sotto. Il conto nostro resta per ciò che la libreria non sa fare: un punto in aria,
  e ciò che il globo nasconde. A terra coincidono entro un centesimo di pixel.
- **La strada passa su una tela.** Sul rilievo ogni punto va dove lo mette il monte, e un tratteggio SVG non lo
  sa fare. I punti stanno fermi sul terreno: girando la mappa non scivolano.
- **Il bottone c'è solo a mappa arrivata**, e a ogni apertura è spento (D30).
- **Se il rilievo non risponde la mappa si inclina lo stesso**, senza monti, e lo dice. Riaccendendo si richiede.

### La quota di chi guarda

Con i monti alzati di 3 volte, una città a 2000 metri sta a 6000. Guardando il livello del mare il suo numero
esce dallo schermo; incollando lo sguardo al terreno, come fa la libreria da sola, la camera sobbalza su ogni
monte mentre segue un treno. Quindi nei movimenti nostri lo sguardo insegue il terreno in un quarto di secondo, e
sotto un dito ci pensa la libreria. Molto vicino a una città alta la quota si prende di colpo: con la camera
sotto terra la libreria cambia zoom e inclinazione, e non li rimette.

La quota viene da `terrain.getElevationAndDEMStateForLngLat()`, che ha un tipo ma non è nella documentazione: va
riguardata a ogni aggiornamento di MapLibre.

### Quanto pesa

Una visita intera, misurata con i servizi veri: telefono da 390×844 a 3 pixel per punto, cache vuota, quattro
tappe fra Giappone e Corea.

| passo | strade e nomi | quote |
|---|---|---|
| la mappa piatta, in pagina e a tutto schermo | 14 richieste, 2,0 MB | |
| accendere il 3D | 7, 0,2 MB | 9, 0,9 MB |
| andare su una tappa e seguire il treno fino alla prossima | 26, 2,2 MB | 18, 1,6 MB |
| «Mostra tutte le tappe», dal mondo | 6, 0,5 MB | 5, 0,5 MB |
| **in tutto** | **4,9 MB** | **3,0 MB** |

All'estero si va coi dati del telefono. Con le misure della libreria la stessa visita pesava 14,4 MB, e l'hanno
tagliata tre scelte:

- **Una sorgente sola per le ombre e per il terreno.** La libreria ne consiglia due, e lo scrive in console: solo
  di quote, un viaggio in treno passava da 1,8 a 5 MB. Le ombre vengono appena più fini, e a occhio non si vede.
- **Verso l'orizzonte i riquadri sono più larghi** (`FAR_DETAIL`): laggiù c'è la foschia.
- **Scendendo dal globo non si chiedono i riquadri di passaggio** (`passing()`). Erano 7,6 MB in quattro
  secondi, col telefono arrivati a movimento finito: un riquadro del mondo a livello 2 pesa mezzo megabyte. Il
  tetto si mette al `maxzoom` della sorgente, e non a `calculateTileZoom`: sul globo, da lontano, quello la
  libreria non lo guarda. Le foto del satellite restano fuori: un riquadro pesa 40 KB, e larghe si vedevano
  sfocate per tutto l'ultimo secondo.

⚠️ Chi rimisura conti le richieste dal contesto del browser (`requestfinished`), non dalla pagina: le strade le
scarica un worker, e il protocollo della pagina non le vede. Una prima misura dava alla mappa piatta 99 KB.

### Come è provata

Le funzioni di `lib/trip-map-depth.ts` e lo stile hanno le loro prove (`npm test`). In un browser vero ci sono
nove scenari, in `tests/e2e/viaggi-mappa-3d.spec.ts`: si accende e si spegne, il mezzo che fa la strada, la
discesa dal mondo, il dito che la ferma, il movimento ridotto, il rilievo muto, la scheda grafica tolta e ridata,
la tappa dietro il globo, il computer. Il tempo della scena si ferma e si porta avanti a mano. Le quote finte sono
tutte a zero: come vengono i monti lo dicono solo gli occhi. Le richieste nuove stanno nello scenario «che cosa
esce» di `viaggi-mappa.spec.ts`.

La CI non ha una scheda grafica e disegna col processore, e le macchine di GitHub non vanno tutte alla stessa
velocità. Su quelle lente fra un fotogramma e l'altro passava anche un minuto, e in due giri su quattro sono caduti
scenari sani. Erano le ombre dei monti, che col processore costano più di tutto il resto: nei servizi finti ora si
disegnano trasparenti (`tests/e2e/support/maps.ts`), e a zero metri non si vedevano comunque. Chi vuole rifare qui
quella lentezza deve stringere anche il processo grafico di Chromium, che si rimette da solo su tutti i processori.

### Trovato scrivendo

- **Scendendo dal globo il viaggio usciva dai lati** e poi rientrava: la Terra girava ancora mentre la mappa si
  era già avvicinata. Ora più ci si avvicina, prima smette di girare.
- **Partendo girati dall'altra parte la camera scattava**: a girarsi di oltre 90° ci mette adesso un secondo e mezzo.
- **Cambiando tema i monti tenevano i colori di prima**: col rilievo la libreria disegna i riquadri una volta, al
  cambio di stile, e non segue la dissolvenza dei colori. Col 3D la dissolvenza non c'è.
- **Un decimo del tempo andava in una misura della pagina**: l'altezza della mappa, letta a ogni fotogramma dopo
  aver spostato i numeri, faceva rifare l'impaginazione. L'ha trovato il profilo con nove tappe, non l'occhio.
- **`filter` su una tela Safari non lo conosce**: l'ombra morbida è quella di una forma disegnata fuori dallo
  schermo.

### Trovato dalla revisione

- **Il disco dell'auto compariva a piena grandezza sopra un numero**, spariva, e rinasceva partendo: era creato
  subito, e prendeva il suo aspetto solo al primo passo. Tornando indietro copriva la città d'arrivo.
- **Con la rete lenta restava scritto «Il rilievo non risponde»** coi monti già a schermo: la frase la toglieva solo
  il bottone.
- **Col tipo «Rilievo» la discesa dal mondo scaricava tutto**: il tetto valeva per due sorgenti su tre.
- **Spegnendo il 3D e trascinando subito**, la mappa saltava all'arrivo e il gesto andava perso. Ora sotto un dito
  si raddrizza dov'è.

### Trovato nel collaudo

Con i servizi veri, a otto larghezze fra telefono, tablet e computer, nei due temi e nelle due lingue.

- **Spento il 3D dopo «Mostra tutte le tappe», la costa era quella vista dallo spazio.** Oltre il `maxzoom` di
  una sorgente la libreria non allarga il riquadro del mondo: ne ritaglia un pezzo e lo tiene col nome di quello
  vero. Col tetto della discesa i ritagli restavano sulla mappa. Con `zoomLevelsToOverscale: undefined` i riquadri
  allargati hanno un nome loro, e quelli veri si chiedono.
- **L'aereo usciva dalla mappa**: si inquadravano le città, e un volo verso nord su un computer saliva 200 pixel
  sopra il bordo. Ora l'inquadratura tiene dentro anche l'arco.

### Limiti

- **Un giro del mondo** che torna alla città di partenza ha lì due numeri uno sull'altro: sulla mappa piatta sono
  un mondo più in là, sul globo è lo stesso punto. L'elenco li ha tutti e due.
- **Dopo che la scheda grafica se ne va e torna**, la libreria scrive in console molti avvisi sulle risorse
  perse. La mappa che torna è giusta.
- **La fluidità** è misurata su un computer, anche rallentato. Su un telefono vero la giudica chi lo ha in mano.
