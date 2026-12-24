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

Misurato con i servizi veri, telefono da 390×844 a 3 pixel per punto, a cache vuota.

| cosa | richieste | peso |
|---|---|---|
| la mappa piatta sul Giappone | 3 | 99 KB |
| accendere il 3D sul Giappone | 22 | 1,9 MB |
| seguire il treno da Tokyo a Kyoto | 18 | 1,8 MB |
| lo stesso, con una sorgente per le ombre e una per il terreno | 54 | 5,0 MB |

La libreria consiglia due sorgenti, e lo scrive in console. Le ombre vengono appena più fini: cambia un punto su
quindici, e a occhio non si vede. All'estero si va coi dati del telefono, e una basta.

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

### Limiti

- **Un giro del mondo** che torna alla città di partenza ha lì due numeri uno sull'altro: sulla mappa piatta sono
  un mondo più in là, sul globo è lo stesso punto. L'elenco li ha tutti e due.
- **Dopo che la scheda grafica se ne va e torna**, la libreria scrive in console molti avvisi sulle risorse
  perse. La mappa che torna è giusta.
- **La fluidità** è misurata su un computer, anche rallentato. Su un telefono vero la giudica chi lo ha in mano.
