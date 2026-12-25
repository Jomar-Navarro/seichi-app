# Viaggi, i voli e gli scali — #340

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva (2026-12-24)

Jomar: «Per ora noi contiamo le tappe e non i voli o gli scali, vorrei che aggiungessi anche quelli».
Un viaggio in Giappone comincia in aeroporto e ci finisce, e quel giorno la pagina non sapeva niente:
diceva la prima tappa, dove si dorme il giorno dopo.

### Le decisioni

- **Uno scalo non è una tappa** (confermato da Jomar): non ci si dorme, non ha un alloggio, e contarlo
  fra le tappe avrebbe spostato i numeri sulla mappa. Ha un conto suo.
- **Andata e ritorno ci sono tutti e due** (confermato da Jomar).
- **Lo scalo si ricava** da due voli di seguito, e non si scrive: sarebbe una seconda verità, falsa appena
  cambia un orario. Oltre le 24 ore è una sosta, e si scrive come tappa.
- **Un volo non è legato a una tappa.** Il ritorno non ne ha una d'arrivo, e spostare le tappe (#345) non
  deve perdere un biglietto già comprato.
- **Le ore sono quelle del biglietto, senza fuso.** Chiedere il fuso a chi scrive sarebbe un campo che
  nessuno sa riempire. Il prezzo è che la durata del volo non si può mostrare, e non la si mostra.
- **Nei giorni di volo la sezione sale.** La prima proposta la metteva sopra a tutto; Jomar ha voluto
  prima il budget: «preferisco vedere prima il budget rispetto il volo e le tappe».
- **Niente codice di prenotazione.** Chi lo ha, col cognome cambia il volo: Seichi non è il posto dove
  tenerlo. Resta sul biglietto, o nelle note se uno ce lo mette.
- **Niente orari dal vivo.** Servizi gratuiti e affidabili non ce ne sono, e vorrebbero sapere quando e
  dove si vola. «Stato del volo» apre Google col solo numero, quando lo si tocca.
- **La mappa e il giro in 3D coi voli** sono un pezzo a parte, più sotto: col primo la mappa restava quella
  delle tappe.

### Come è fatto

- `20261201_trip_flights`: si scrive diretta, con la RLS, come le tappe; a viaggio chiuso la ferma
  `guard_closed_trip()`.
- `lib/trip-flights.ts`, funzioni pure: in che ordine, fra quali tappe, gli scali, dove si è adesso, cosa
  proporre. `lib/flight-words.ts` le parole, `lib/clock-input.ts` l'ora scritta con quattro cifre.
- `TripFlightSheet` legge, `TripFlightForm` scrive; l'elenco e la sezione sono quelli delle tappe.
- `useClientClock()`: l'ora del telefono, riletta quando si torna nell'app.

### Trovato lavorandoci

- **Il cambio di data.** Un volo che attraversa il Pacifico arriva, sull'orologio, prima di partire. Per
  sola ora di partenza il volo dopo finiva prima di lui, e un «l'arrivo viene dopo la partenza» nel
  database lo avrebbe rifiutato.
- **«Lo stesso posto» sono due domande.** Haneda e Narita sono 60 km ma fanno uno scalo, quindi la
  distanza vale fino a 100. Guardando l'app coi posti veri, però, fra le scelte rapide mancava Kyoto: a 43
  km da Osaka contava come lei. Le prove non lo vedevano, perché usavano nomi senza punto.
- **Un ritardo grande nascondeva la coincidenza persa** (revisione). Spostato dopo la partenza del
  secondo, il primo volo gli finiva sotto, e nessuno dei due era più «il volo prima» dell'altro. E un
  ritardo oltre la mezzanotte teneva il giorno d'arrivo salvato: ora un volo che si modifica lo ha
  scelto a mano solo se è diverso da quello che si proporrebbe.
- **La correzione ne aveva portati altri due** (seconda revisione). Rimesso il volo in ritardo davanti,
  chi aspettava in aeroporto risultava «in volo» su quello perso; e un viaggio che va in una città e torna
  da un'altra (Tokyo–Sapporo, Hakodate–Tokyo) veniva letto al contrario, come una coincidenza persa. Ora
  un volo passa davanti a quelli già partiti solo se parte prima che atterrino, e su un volo perso non si
  è mai. Una terza lettura ha trovato che in un giro (Tokyo–Sapporo–Osaka–Tokyo) il ritorno passava per
  primo: chi riparte da dove è atterrato il volo di prima è già al suo posto.
- **A scegliere la regola sono stati i numeri**, dopo tre letture che trovavano ogni volta un caso nuovo:
  40.000 itinerari a caso coi fusi veri e un volo in ritardo fino a 8 ore. Chi è puntuale resta sempre in
  ordine; in ritardo l'ordine è giusto nel 97%, nel 2,6% resta quello dell'orario e la coincidenza persa
  non si dice, in uno su 1500 è sbagliato. Restano fuori due casi: il secondo volo già atterrato, che dalle
  sole ore è uguale al viaggio che torna da un'altra città, e un volo verso ovest fra posti scritti a mano
  senza un punto, che senza i fusi sembra già atterrato.
- **L'ultima lettura ne ha trovati altri due**, sempre con ore di ritardo, e restano così. Tre voli nello
  stesso giorno con un rientro via terra in mezzo (Sapporo–Osaka, Osaka–Tokyo in ritardo, treno, Osaka–Sapporo):
  correggerlo sbagliava 16 itinerari su 200.000 in più. E un secondo volo che atterra pochi minuti dopo la
  partenza di quello in ritardo: la longitudine sbaglia il fuso fino a mezz'ora, e lo dà già atterrato.
- **Il giorno d'arrivo** si stima dalla longitudine dei due posti: su Helsinki–Tokyo dice «il giorno
  dopo», su un volo verso est nel Pacifico «lo stesso giorno, o quello prima».

### Collaudo

- `lib/trip-flights.test.ts`, `flight-words`, `clock-input`, `stops-motion`; `voli.test.sql` (pgTAP).
  45 mutazioni di «dove si è adesso»: cadono tutte.
- `viaggi-voli.spec.ts`: l'andata con uno scalo scritta di fila, il giorno della partenza a quattro ore
  diverse, dallo scalo all'altro volo, la partenza spostata e una coincidenza persa. Controprove v1–v7.
- Le schermate vere confrontate una per una con le tavole, telefono e computer.

## I voli sulla mappa (2026-12-25)

Il secondo pezzo: la mappa sa che il viaggio comincia da casa e ci finisce.

### Le decisioni della mappa

- **Si inquadrano le tappe, non i voli.** Con Roma nell'inquadratura il Giappone sarebbe tre puntini in un
  angolo. Le strade verso casa escono dal bordo: si capisce che si parte e si torna, e la mappa resta quella di
  prima, identica.
- **Casa e gli scali sono cerchietti col nome**, senza numero: un numero direbbe che ci si dorme. Se
  l'aeroporto è nella città di una tappa, l'arco finisce sul suo numero. Lo stesso scalo all'andata e al
  ritorno è un cerchietto solo.
- **In 3D il giro comincia da casa**: dal mondo si scende sul primo volo, e il viaggio intero si vede alla fine.
  Passarci prima vorrebbe dire scendere in Giappone e risalire subito.
- **In quello piatto la camera sta ferma**: il primo aereo entra dal bordo, si fanno le tappe, l'ultimo esce. Una
  strada che da lì non si vede non prende tempo: Roma–Helsinki sarebbe un secondo in cui non succede niente.
- **Sul computer un volo si sceglie dall'elenco**, dove mappa ed elenco si vedono insieme: resta solo il suo
  viaggio, scali compresi. Sul telefono la riga apre il volo, come prima.
- **Un volo che la mappa non sa disegnare apre il suo pannello.** Un aeroporto scritto a mano può non avere un
  punto: si cerca il suo nome fra le tappe e gli altri voli, mai fuori. Se non si trova, la strada che lo salta
  non ha un mezzo, perché non si sa.
- **Senza una tappa con un punto la mappa non c'è**, anche se i voli ne hanno: è la mappa delle tappe.

### Come è fatta la mappa

- `tripRoute(stops, flights)` percorre il viaggio come lo si fa (`roadOf()`): prima le tappe, con gli stessi
  indici di sempre, poi i cerchietti (`n: null`). Senza voli la strada è identica a quella di prima.
- Le longitudini si srotolano una sull'altra: chi fa il giro del mondo torna a casa un mondo più in là.
- Una strada fatta due volte si disegna una volta sola (`twin`), o i puntini si vedevano doppi.
- `flownWith()` è il viaggio di un volo, coi voli uniti da scali; la scena lo tiene in `flown`, e `sees()` dice
  che cosa si vede.
- Verso i servizi non parte una richiesta nuova. I riquadri però possono essere anche quelli intorno a casa e
  agli scali, quando si guarda un volo: nel viaggio della scheda sono dei livelli 3 e 4, mezza Europa ciascuno.

### Trovato facendo la mappa

- **Il 3D andava a metà velocità.** Le strade si disegnano a puntini, e di ognuno si chiede dove cade sui
  monti. Dei voli dietro il globo non si vedeva niente, e si cercava lo stesso: 9.680 conti a fotogramma
  guardando tutto il Giappone, contro i 98 dello stesso viaggio senza voli. Ora sono 752, con gli stessi puntini:
  657 mila confrontati uno per uno.
- **Il giro pesava il triplo.** I riquadri di passaggio non si chiedevano solo scendendo dal globo; coi voli
  si risale e si riscende altre volte, e un riquadro del mondo pesa mezzo megabyte. L'ha chiesto la lettura
  del pezzo, l'ha detto la misura.
- **Da una via di Osaka all'Eurasia la camera schizzava via**: il tempo di uno spostamento contava la distanza
  e lo zoom, non quanto corre il mondo a metà strada. Ora dura quanto serve (`calm()`), e i giri senza voli
  sono rimasti uguali.
- **L'aereo entrava dal bordo minuscolo.** È piccolo quando parte e quando arriva, e sul telefono dell'arco si
  vede solo l'ultimo pezzo.
- **Un volo appena scelto volava fra posti senza nome**: i nomi arrivavano a giro finito.
- **Un nome copriva la strada di un volo**, che gira intorno alle tappe. Ora la lascia libera se ha un altro
  posto. Vale anche senza voli: in 9 inquadrature su 60 un nome ha cambiato lato, sempre perché stava su una
  strada. Il Giappone piatto è rimasto com'era.

### Quanto scorre

Telefono 414×896 col processore rallentato quattro volte, servizi veri, due giri. Quanti fotogrammi passano i
34 millesimi:

| | senza voli | coi voli, all'inizio | coi voli |
|---|---|---|---|
| trascinarla in 3D | 1,7 e 2,6% | 58 e 36% | 5,6 e 3,8% |
| il giro in 3D | 12,0 e 11,7% | 30 e 26% | 20,7 e 16,7% |
| piatta, trascinarla o «Mostra tutte» | 0 | 0 | 0 |

Il giro coi voli attraversa il mondo, e i fotogrammi lunghi sono quelli in cui arrivano i riquadri.

### Quanto pesa la mappa

Come in `fase-viaggi-mappa-3d`: telefono 390×844 a 3 pixel per punto, cache vuota, servizi veri, tipo «Mappa»,
le richieste contate dal contesto del browser. Il viaggio della scheda, con e senza i suoi quattro voli.

| passo | senza voli | coi voli, all'inizio | coi voli |
|---|---|---|---|
| la mappa piatta | 0,6 MB | 0,6 MB | 0,6 MB |
| accendere il 3D | 2,0 MB | 2,2 MB | 2,2 MB |
| il giro | 6,4 MB | 18,2 MB | **11,6 MB** |

Ciò che i voli aggiungono al giro sono i posti dove si arriva: scendere su Roma e Helsinki costa 3,8 MB, risalire
da Osaka verso il globo 2,3. Fermare quelli di passaggio già dal livello 4 ne toglierebbe un altro e mezzo, ma
lascerebbe la costa sgranata accanto a Osaka.

### Collaudo della mappa

- `lib/trip-map.test.ts` e `trip-map-depth.test.ts`: la strada coi voli, il giro del mondo, un capo senza punto,
  l'inquadratura uguale con e senza voli, il giro e i suoi passaggi. 28 difese tolte una alla volta: quattro
  non le guardava nessuno, e hanno avuto la loro prova.
- Scenari nuovi in `viaggi-mappa`, `viaggi-mappa-movimento` e `viaggi-mappa-3d`, coi servizi finti; «che cosa esce»
  ora ha anche i voli. Controprove p42–p48, v8–v11, t22. Due al primo giro restavano verdi: lo
  scenario del 3D guardava mezzo secondo troppo tardi, e il volo eliminato lo lasciano andare in due.
- Le schermate vere confrontate con le tavole, telefono e computer, scuro e chiaro, e i giri guardati a
  fotogrammi, come un filmato.
