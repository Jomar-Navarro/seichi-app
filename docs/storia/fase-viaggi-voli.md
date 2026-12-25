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
- **La mappa e il giro in 3D coi voli** sono un pezzo a parte: qui la mappa resta quella delle tappe.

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
