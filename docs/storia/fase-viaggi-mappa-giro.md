# Viaggi, il giro di tutte le tratte in 3D — #320

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

Dopo il 3D (`fase-viaggi-mappa-3d`) Jomar l'ha provato sul telefono. Il globo gli va bene. Ma «Mostra tutte
le tappe» disegnava le strade senza nessun mezzo, e tutte da lontano: fra due tappe vicine non si capiva che
cosa stesse partendo. Le misure sono in `docs/design/schede/viaggi-movimento.md` § 5.

### Le decisioni

- **Dopo il globo si va su una tratta alla volta**, e lì il suo mezzo parte. Kyoto e Osaka, che sul telefono
  nel viaggio intero distano 29 pixel, ne occupano 371.
- **Si inquadrano i due capi, fermi.** La prima idea era di seguire il mezzo come toccando una tappa, coi capi
  fuori dallo schermo: si vedeva correre qualcosa, non da dove a dove.
- **Il nord resta in alto**, e lo sguardo gira di pochi gradi. Girando su ogni rotta, fra una tratta e l'altra
  ci si perde.
- **Anche l'autobus è di carta.** Jomar lo cercava insieme al treno e all'aereo, e un disco accanto a loro sembrava
  un segnaposto. Auto, traghetto e piedi tengono il disco.
- **Il giro si può saltare.** Due tratte durano 13 secondi, quattro 21, dieci 25: chi l'ha già visto ripreme il
  comando e ha il viaggio intero. Un dito sulla mappa la ferma dov'è, come sempre.
- **I nomi sono due alla volta**, quelli dei capi, e arrivano quando i numeri sono abbastanza lontani fra loro.
- **La mappa piatta non cambia**, e nemmeno il movimento ridotto.

### Le foto del satellite

Sul mare comparivano riquadri scuri. Le foto di Mapterhorn sono due raccolte: fino al livello 6 una col fondo
del mare disegnato di blu, dal 7 una in cui l'acqua è quasi nera. Una mappa piatta ne vede una alla volta;
inclinata chiede livelli diversi da vicino e da lontano, e le mescolava. `photoLevel()` le tiene tutte dalla
parte di quella che si vede al centro, tranne verso l'orizzonte, dove c'è la foschia. I riquadri in più non sono
serviti: fra 5 e 14 a vista, prima e dopo.

Il cambio di raccolta l'hanno mostrato i riquadri aperti uno per uno. Il colore medio, misurato prima, dava il
livello sbagliato.

### Quanto pesa

Telefono da 390×844, cache vuota, quattro tratte fra Giappone e Corea, con le foto del satellite.

| passo | peso |
|---|---|
| le tratte e il ritorno | 10,8 MB |
| con «Mappa» invece delle foto | 7,6 MB |
| la seconda volta | quasi niente |

Sono 2,7 MB a tratta, meno che toccando le tappe una per una. Chiedere riquadri più larghi anche negli
avvicinamenti (`passing()`) non toglieva niente: sono brevi, e i riquadri d'arrivo servono comunque.

### Come è provato

I conti in `lib/trip-map-depth.test.ts`, su sette viaggi e quattro schermi: i capi sempre in vista, un mezzo alla
volta, nessun salto della camera, i tempi. In un browser vero lo scenario «Mostra tutte» di
`tests/e2e/viaggi-mappa-3d.spec.ts` guarda il treno coi nomi dei suoi capi, la tratta corta da vicino, e il comando
premuto di nuovo.

### Trovato strada facendo

- **I nomi comparivano subito, uno sull'altro**: arrivano dopo metà avvicinamento, insieme al mezzo.
- **Un nome copriva il treno.** Prima bastava che un nome non toccasse un numero; ora lascia libera la strada, e
  se non c'è posto rinuncia prima a stare lontano dal bordo. Il margine dal bordo, aggiunto da solo, aveva
  rimesso «Osaka» davanti all'autobus.
- **Su un telefono steso un numero finiva sotto i bottoni**: l'inquadratura guardava la tratta dritta, e lo sguardo
  poi girava. Il test lo tollerava, con un margine di 30 pixel scritto per farlo passare. E una tratta tutta da
  est a ovest ci arrivava anche ferma: lo spazio libero non contava la colonna dei bottoni, che steso prende metà
  dell'altezza. Ora `insetOf()` la misura.
- **Fra due tratte lontane la camera correva troppo**: il tempo dell'avvicinamento contava lo zoom e non la
  distanza. L'ha detto il test sui salti della camera, con un giro del mondo.
- **Un doppio clic saltava il giro appena partito**, e durante il giro lo faceva ripartire dal mondo.

### Trovato dalla revisione

- **Fra i monti il capo in basso finiva sotto il pannello.** I conti erano al livello del mare, e la camera guardava
  alla quota del terreno sotto il centro: fra due città di valle è una cresta, alzata due o tre volte. Da
  Interlaken a Zermatt, su un telefono, il numero restava coperto per quasi tutta la corsa. Ora un'inquadratura
  guarda alla quota media delle sue tappe, e l'inquadratura e i nomi contano i monti (`rise()`). Vale anche per il
  viaggio intero. Le quote finte degli scenari sono a zero: si vede solo coi servizi veri.
- **La prima correzione era peggio del difetto, e l'ha presa il collaudo.** Una tappa più in basso della quota media
  contava come nascosta dietro il globo: nessuna inquadratura andava bene, e il giro restava sul mondo intero. Il test
  scritto apposta era verde, perché dal mondo intero i due capi stanno sempre dentro lo schermo. Ora pretende anche
  che si vedano e che siano lontani fra loro.

### Limiti

- **Più vicino dello zoom 12 non si va**: due tappe a tre chilometri e mezzo distano 200 pixel, più vicine di così
  restano addosso.
- **Un nome può restare sulla strada** se i bottoni e il pannello prendono ogni altro posto: meglio che un numero
  senza nome.
- **L'inquadratura si decide coi monti già arrivati.** Accendendo il 3D non ci sono ancora, e si adatta solo la quota;
  premendo «Mostra tutte» da molto vicino a una tappa, le tratte lontane si inquadrano come se fossero in piano.
- **Un dito che ferma un avvicinamento** lascia assestare la quota ancora per circa un secondo.
