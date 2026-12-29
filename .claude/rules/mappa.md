---
paths:
  - "lib/trip-map*.ts"
  - "lib/map-*.ts"
  - "lib/places*.ts"
  - "lib/sight-search*.ts"
  - "lib/trip-sights-map*.ts"
  - "components/UI/trip-map-*.ts"
  - "components/UI/traveler.ts"
  - "components/features/TripMap*.tsx"
  - "components/features/TripPlaceField.tsx"
  - "components/features/TripSightHunt.tsx"
  - "components/features/useMapGround.ts"
  - "components/features/useTripMap.ts"
  - "tests/e2e/viaggi-mappa*.spec.ts"
  - "tests/e2e/viaggi-posti-mappa.spec.ts"
  - "tests/e2e/support/maps.ts"
---

# La mappa delle tappe

Storia: `docs/storia/fase-viaggi-mappa`, `fase-viaggi-mappa-3d`, `fase-viaggi-mappa-giro`,
`fase-viaggi-posti-mappa`, e per i voli la seconda metà di `fase-viaggi-voli`. Le misure e i momenti sono in
`docs/design/schede/viaggi-movimento.md` § 4 e 5, il resto dei viaggi in `viaggi.md`.

1. **`maplibre-gl` lo importa solo `lib/map-gl.ts`, e quel file si carica solo con `loadMapGl()`.**
   Perché: un `import` normale porta 255 KB in ogni pagina. Numeri, strada e movimento sono nostri
   (`trip-map-stage.ts`): niente `Marker`, `Popup` né `flyTo()`.
2. ⚠️ **Verso i servizi escono solo i riquadri della zona e il testo di «Dove»**, o di «Da» e «A» in un
   volo, e il nome di un posto da vedere che si cerca, con la zona della sua città: mai il nome del viaggio, le
   date, gli orari, le persone, l'alloggio, un importo. Una richiesta nuova entra nello scenario «che cosa esce»
   e nell'inventario dei dati (#135).
3. **Il punto lo sceglie chi scrive la tappa**, e cambiare il testo lo toglie. Mai cercarlo da un nome
   già salvato. Perché: due città hanno lo stesso nome. I posti da vedere fanno il contrario, qui sotto.
4. **Ciò che la mappa mostra sta anche nell'elenco**, e senza mappa la pagina non perde niente. Un
   guasto ha «Riprova», un browser senza WebGL no; foto o rilievo muti lasciano la mappa semplice.
5. **L'attribuzione si vede sempre** (`MapCredits`, e sotto i posti trovati): è la condizione per usare
   i servizi. Quello della ricerca è gratuito solo per un uso non commerciale.
6. **Ciò che si scrive sopra la mappa porta `data-map-over`**, o un nome gli finisce sotto.
7. **Il fondo si accende e si spegne sulla sola tela** (`seen()`), mai sul suo contenitore: lì dentro
   stanno anche i numeri. Perché: sparivano per tutta l'attesa, e `toBeVisible()` non se ne accorge.
8. **Il fondo può andarsene mentre lo si guarda** (iOS toglie la scheda grafica): tra `lost` e il
   ritorno lo stile non si tocca, e i numeri li sposta la scena. Un'attesa riparte quando si torna
   nell'app, e la ricerca di un posto si rifà. Perché: in secondo piano il tempo passa e non arriva
   niente.
9. **La scena e lo schermo intero tagliano con `overflow-clip`**, mai `overflow-hidden`, che per il
   browser scorre ancora. Perché: portando in vista un numero lontano, da tastiera o con un lettore di
   schermo, tutta la schermata scivolava via coi suoi comandi.
10. **Si inquadrano le tappe, mai i voli** (`stopsOnly()`): le loro strade escono dal bordo verso casa.
    Perché: con Roma nell'inquadratura il Giappone è tre puntini. Fa eccezione un volo scelto sul computer,
    che si guarda da solo (`flownWith()`): chi resta nascosto (`sees()`) non toglie posto ai nomi degli altri.
11. **Un posto dei voli che non è una tappa ha `n: null` e sta dopo le tappe** in `Route.stops`: un
    cerchietto col nome, che non si tocca. Chi lavora per indice o cerca la tappa accanto lo salta. Perché:
    se no accanto a Osaka c'è l'aeroporto di casa, e da vicino la mappa guarda mezzo mondo.

## I posti da vedere (#378)

1. **Il nome di un posto è solo la prima domanda**: il punto lo sceglie la persona fra quelli trovati, e
   correggere il nome non lo toglie. Perché: si scrive «il museo dei robot», e si cerca «Miraikan».
2. **Nominatim si interroga con Invio o con un tocco, mai mentre si scrive**: al massimo una richiesta al
   secondo, le risposte tenute, e la sola origine come referrer (`lib/sight-search.ts`). Dal browser, mai dal
   server. Perché: sono le sue condizioni, e valgono per tutta l'app insieme; l'indirizzo di Vercel è di tutti,
   e chi ne abusa farebbe rifiutare anche Seichi.
3. **Un posto che non si trova resta nell'elenco, e lo si dice** nella sua pagina, per nome se è uno solo.
   «Nessun posto trovato» e «La ricerca non risponde» sono due frasi. Perché: un nome italiano su sette non c'è.
4. **Da lontano i numeri, da vicino i posti** (`nearness()`), mai tutti e due pieni. Il viaggio intero si ferma
   prima di quella soglia (`whole()`), un'inquadratura di posti la anticipa (`earlier()`), e finché un mezzo
   viaggia si vedono i numeri (`depart()`). Perché: con le tappe tutte in una città i numeri non si vedrebbero
   mai, e con un posto lontano dagli altri non si vedrebbero i posti.
5. **Dove guardare lo dice React con un `Frame`** (`stage.look()`); un gesto a mano cambia solo ciò che si legge
   (`wander()`), e mai la città della pagina. Perché: chi trascina è già dove vuole, e sotto c'è il suo elenco.
6. **Lo schermo intero misura `cardHost`, mai la card.** Perché: quando nascono insieme il `ref` di chi sta fuori
   arriva dopo, e la mappa restava vuota.
7. **Un passo dentro la mappa è un `MapStep`**: Indietro ed Esc tornano a quello di prima, e solo dal primo si
   chiude. Chi salva e insieme lascia il passo salva dopo (`whenTopEntryGone()`). Perché: per Next quel passo è
   un ritorno, e scarta la risposta dell'action.
8. **La mappa è in mano a qualcuno anche se l'evento non lo dice** (`grab()` in `map-gl.ts`): la rotella si
   ascolta a parte. Perché: il suo primo scatto la libreria lo annuncia come un movimento nostro.

## Il 3D

1. **Il 3D è uno stato del fondo** (`tilt()` in `map-gl.ts`), scritto nello stile
   (`mapStyle(…, relief)`), mai in `MapLook` né con `setTerrain()`. Perché: `setStyle()` toglie ciò
   che lo stile non dice, e a ogni cambio di tema i monti sparivano.
2. **Spento non scarica niente; acceso, si scarica il meno che si può.** Terreno e ombre hanno la stessa
   sorgente, lontano i riquadri sono larghi (`FAR_DETAIL`), e quando un movimento guarda il mondo da
   lontano non si chiedono quelli di passaggio (`passing()`, e nel giro `Tour.passes`), tranne le foto, che
   pesano poco e si vedrebbero sfocate. Perché: all'estero si paga coi dati del telefono, e così pesa la
   metà; una risalita sola verso un volo erano sei megabyte. Il tipo «Rilievo» tiene la sua
   sorgente, o le ombre sparirebbero accendendo. `zoomLevelsToOverscale` resta `undefined`, o i ritagli
   della discesa prendono il posto dei riquadri veri.
3. **Dove cade un punto a terra lo dice la libreria** (`project()`), che conosce i monti. `see()`
   serve per ciò che vola e per ciò che il globo nasconde.
4. **Un numero dietro il globo è trasparente e non si tocca** (`data-behind`), ma resta un bottone: il
   fuoco della tastiera ci arriva e il globo gira. Perché: con `visibility` uscirebbe dal giro del Tab.
5. **Dentro un movimento non si misura la pagina** (`clientHeight`, `getBoundingClientRect()`): si
   legge in `resize()`. Perché: ogni lettura rifà l'impaginazione, e a processore lento era un decimo
   del tempo.
6. **La quota del punto guardato la governa `map-gl.ts`**: nei movimenti nostri insegue il terreno, o la
   media delle tappe che si inquadrano (`Eye.over`); sotto un dito ci pensa la libreria. Un conto su
   dove cade una tappa conta i monti (`rise()`). Perché: incollata al terreno la camera sobbalza su ogni
   monte, ferma al livello del mare una città alta esce dallo schermo, e guardando la cresta fra due
   città quella in basso finiva sotto il pannello.
7. **Un mezzo nuovo di carta è un modello in `trip-map-depth.ts`**, col suo nome in `isPaper()`: facce
   piane e niente file da scaricare. Un mezzo senza modello tiene il disco della mappa piatta.
8. **Dove un mezzo parte si vedono i due capi della tratta, e niente gli sta davanti**: `wholeEye()`
   conta anche quanto gira lo sguardo (`sway`), e un nome va sulla strada solo se non ha altro posto
   (`shy`; da fermi vale per tutte le strade, `roads()`). Perché: nel viaggio intero due tappe vicine sono
   due puntini, e il nome copriva il mezzo che usciva dal numero.
9. **In una vista le foto del satellite sono di una raccolta sola** (`photoLevel()`). Perché: fino al
   livello 6 il mare è blu, dal 7 quasi nero, e inclinata la mappa ne chiede di tutti e due.
10. **Dove un puntino non può esserci non si chiede dove cade** (`roadDots()`): fuori dallo schermo, dietro
    il globo, fra due già vicini. Perché: ogni domanda è un conto della libreria sui monti, a ogni
    fotogramma, e coi voli dietro il globo il 3D andava a metà velocità.
