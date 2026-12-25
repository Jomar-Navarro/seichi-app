---
paths:
  - "lib/trip-map*.ts"
  - "lib/map-*.ts"
  - "lib/places*.ts"
  - "components/UI/trip-map-*.ts"
  - "components/UI/traveler.ts"
  - "components/features/TripMap*.tsx"
  - "components/features/TripPlaceField.tsx"
  - "components/features/useMapGround.ts"
  - "tests/e2e/viaggi-mappa*.spec.ts"
  - "tests/e2e/support/maps.ts"
---

# La mappa delle tappe

Storia: `docs/storia/fase-viaggi-mappa`, `fase-viaggi-mappa-3d` e `fase-viaggi-mappa-giro`. Le misure
e i momenti sono in `docs/design/schede/viaggi-movimento.md` § 4 e 5, il resto dei viaggi in
`viaggi.md`.

1. **`maplibre-gl` lo importa solo `lib/map-gl.ts`, e quel file si carica solo con `loadMapGl()`.**
   Perché: un `import` normale porta 255 KB in ogni pagina. Numeri, strada e movimento sono nostri
   (`trip-map-stage.ts`): niente `Marker`, `Popup` né `flyTo()`.
2. ⚠️ **Verso i servizi escono solo i riquadri della zona e il testo di «Dove»**, o di «Da» e «A» in un
   volo: mai il nome del viaggio, le date, gli orari, le persone, l'alloggio, un importo. Una richiesta nuova entra nello scenario
   «che cosa esce» e nell'inventario dei dati (#135).
3. **Il punto lo sceglie chi scrive la tappa**, e cambiare il testo lo toglie. Mai cercarlo da un nome
   già salvato. Perché: due città hanno lo stesso nome.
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

## Il 3D

1. **Il 3D è uno stato del fondo** (`tilt()` in `map-gl.ts`), scritto nello stile
   (`mapStyle(…, relief)`), mai in `MapLook` né con `setTerrain()`. Perché: `setStyle()` toglie ciò
   che lo stile non dice, e a ogni cambio di tema i monti sparivano.
2. **Spento non scarica niente; acceso, si scarica il meno che si può.** Terreno e ombre hanno la stessa
   sorgente, lontano i riquadri sono larghi (`FAR_DETAIL`), e scendendo dal globo non si chiedono quelli
   di passaggio (`passing()`), tranne le foto, che pesano poco e si vedrebbero sfocate. Perché:
   all'estero si paga coi dati del telefono, e così pesa la metà. Il tipo «Rilievo» tiene la sua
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
   (`shy`). Perché: nel viaggio intero due tappe vicine sono due puntini, e il nome copriva il mezzo
   che usciva dal numero.
9. **In una vista le foto del satellite sono di una raccolta sola** (`photoLevel()`). Perché: fino al
   livello 6 il mare è blu, dal 7 quasi nero, e inclinata la mappa ne chiede di tutti e due.
