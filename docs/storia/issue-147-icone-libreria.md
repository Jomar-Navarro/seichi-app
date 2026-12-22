# #147 — la libreria delle icone, una per categorie e obiettivi

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

Aperta il 2026-11-03 usando l'app, fatta il 2026-12-22. Nessuna migration.

### Il difetto

- Una spesa poteva avere solo le 16 icone delle spese: l'aereo stava fra i
  risparmi. Categorie diverse finivano con la stessa icona.
- Gli obiettivi ne avevano otto. ⚠️ Un obiettivo con un'icona fuori dalle otto
  (il salvadanaio, scelto dalle categorie) si apriva con l'aereo selezionato, e
  salvando qualunque altra cosa lo si scriveva.
- Il server scriveva qualunque stringa ricevesse.
- Cinque punti cercavano l'icona per conto loro, con tre ripieghi diversi.

### Com'è fatta

- **`lib/icon-library.ts`**: 200 id in 15 temi, le proposte per tipo, la ricerca.
  Solo stringhe: le action controllano un id (`isIconId`) senza importare i
  disegni.
- **`lib/icon-map.ts`**: id → disegno. Il set Seichi vince dove c'è, il resto è
  Lucide. `CategoryIcon` è l'unico che disegna, con l'unico ripiego (il punto).
- **`lib/i18n/dictionaries/icons.ts`**: nome e parole chiave, in due lingue.
- **`IconPicker`**: lo stesso nei due pannelli.

### Decisioni prese scrivendo

- **Gli id sono nostri.** La ragione si è vista scegliendole: in Lucide 1.94
  `bike` è già solo un alias di `person-cycling`. Con il suo nome nel database,
  una major lo avrebbe trasformato in un punto.
- **Le parole non stanno in `t`**, come diceva la issue. `t` viaggia nell'HTML
  di ogni pagina: la home avrebbe pagato duecento nomi, con le parole chiave, che
  non mostra. Il selettore le importa dal modulo suo; `t` resta grande com'era.
- **La libreria si apre in un pannello suo**, dal bottone «Tutte le icone». La
  issue la metteva nel modulo, sotto le proposte: duecento caselle avrebbero
  spinto «Salva» in fondo a duemila pixel. È il primo `BottomSheetShell` dentro
  un altro: Indietro ed Esc chiudono solo lui (#214, #165).
- **Tre icone ritirate** (`UtensilsCrossed`, `Building2`, `BarChart3`): nella
  griglia erano il doppione di un'altra. Chi le ha le tiene, col loro disegno.
- **Senza una scelta l'icona segue il tipo, dopo una scelta resta.** «Resta
  sempre», come diceva la issue, faceva nascere un risparmio col carrello.
- **La ricerca vuole l'inizio di una parola** («ape» non trova le scarpe), mette
  prima i nomi, e se nessun nome risponde lascia libera l'ultima lettera: «cani»
  trova il cane. Le due versioni scartate, dai test: accorciare la parola e
  basta portava la canna da pesca e il grafico a candele; farlo solo a zero
  risultati non scattava, perché l'osso ha «cibo per cani» fra le parole.
- **La scelta la dicono fondo e anello**, non il colore del tipo (v2 §6), come
  già nel pannello dell'obiettivo.
- **`CategorySheet` è passata ai pezzi della v2** (`Field`, `Chip`,
  `SegmentedControl`): un selettore solo in due pannelli di materiale diverso
  sarebbe stato fuori posto in uno dei due. La lista delle categorie no.
- **Nessun mockup**, che la issue metteva al passo 0: Jomar ha affidato le
  scelte, e la prova è l'app vera, nei due temi, a 414 e a 1280.

### Trovati per strada

- **Riprovare creava una seconda categoria.** Se la categoria si scriveva e il
  suo limite no, «Crea categoria» restava lì e ne faceva un'altra. Ora il
  pannello ricorda quella nata (`createdId`), come il modale del movimento.
- **Un guasto del server durante il salvataggio non diceva niente**: mancava il
  `catch`.
- **Il chip scelto poteva stare fuori dal bordo**: aprendo un abbonamento, il
  suo tipo era l'ultimo della riga. `ChipRow` si apre sul chip scelto, anche per
  il tipo di un conto.

- **Le icone ricomparivano sopra la ricerca** scorrendo la libreria (visto da
  Jomar provandola, su computer e telefono). `sticky top-0` conta dal bordo
  interno del margine del pannello, e quella fascia restava scoperta: 24 px da
  `lg:`, 8 sotto. Le fotografie non la mostravano, perché nessuna era a metà
  scorrimento. Ora tutta la testata, «Chiudi» compreso, sta a filo del pannello.

### Un pannello dentro un altro, e la cronologia

Uno scenario è caduto una volta sola, a macchina carica: chiudendo la libreria
si chiudeva anche il pannello della categoria, con ciò che c'era scritto.
Registrando la cronologia: il pannello spinge la sua voce con la profondità 1, e
un istante dopo Next la riscrive con uno stato suo, senza la nostra profondità.
Chiusa la libreria si torna lì, la profondità letta è zero, e si chiude tutto.
Succedeva anche con le pause di una persona, aprendo il pannello appena caricata
la pagina, e valeva per ogni pannello annidato, il visore delle ricevute
compreso (#214). Ora chi si apre sopra rimette prima il segno sulla voce di
sotto (`remarkBelow()`).

### La revisione

Cinque rilievi, tutti veri, tutti corretti con il loro scenario:

- «Ristoranti» nasce dall'onboarding con `UtensilsCrossed`, ritirata: il
  pannello segnava scelta la gemella, e toccarla riscriveva l'icona;
- cercando da metà elenco, i nomi trovati restavano sopra il bordo;
- toccando la lente o «Cerca» sul telefono il campo non si apriva: tutta la
  testata era diventata la maniglia del foglio (`data-sheet-title`);
- al fuoco l'elenco saltava, per portare al centro un campo che sta fermo;
- con la risposta del limite persa, svuotarlo e riprovare diceva «salvato» e
  lasciava il limite in vigore.

### Il peso, misurato

JavaScript compresso (gzip) per pagina, `next build` prima e dopo:

| pagina | prima | dopo |
|---|---|---|
| home | 148,6 KB | 169,1 KB |
| `/transazioni` | 142,1 KB | 162,9 KB |
| `/risparmi` | 143,6 KB | 175,1 KB |
| `/impostazioni/categorie` | 138,8 KB | 170,6 KB |
| tutti i file insieme | 676,9 KB | 708,1 KB |

I 20 KB in più delle liste sono i 134 disegni di Lucide, in un file solo che si
scarica una volta e resta in cache. L'alternativa, le liste che caricano solo le
icone usate, le farebbe comparire dopo le righe: scartata.

### Collaudo

- Unitari in `lib/icon-library.test.ts`: l'elenco degli id di prima, copiato a
  mano, dev'essere ancora valido per intero.
- `tests/e2e/selettore-icone.spec.ts`, nove scenari, più uno in
  `indietro.spec.ts`. Le controprove (c1-c10,
  in cima al file) sono state eseguite, e ognuna fa cadere il suo.
- Per provare un'action che fallisce si risponde 500, non si interrompe la
  richiesta: quando la rete cade Next la ripete da sé, e lo scenario passava
  senza che l'errore fosse mai arrivato.
