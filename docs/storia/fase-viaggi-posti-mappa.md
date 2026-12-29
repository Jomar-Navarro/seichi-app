# Viaggi, i posti da vedere sulla mappa — #378

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

Il secondo pezzo della #378. Il primo, il programma giorno per giorno, è in `fase-viaggi-posti`.

### A cosa serve (2026-12-28)

Scritti i posti e divisi per giorno, non si vedeva se quelli di un giorno sono vicini. Jomar ha messo una
condizione sola: gratis.

### Chi trova i posti

| servizio | perché sì, o no |
|---|---|
| **Nominatim** (dati OpenStreetMap) | senza account né costo, e trova musei, templi e quartieri: scelto |
| Google Places | 10.000 ricerche gratis al mese, ma vuole un account di fatturazione |
| Open-Meteo, quello delle tappe | conosce le città: su sei posti di Tokyo ne trovava due |
| Photon | già scartato per le tappe: non parla italiano, e presto risponde 503 |

**Le condizioni di Nominatim** (operations.osmfoundation.org/policies/nominatim, lette il 2026-12-28) hanno dato
la forma alla ricerca:

- al massimo una richiesta al secondo, per tutta l'app insieme;
- vietato cercare mentre si scrive: si cerca con Invio, o toccando;
- le risposte si tengono, e si dice di chi sono i dati;
- chi chiede si presenta. È l'unico servizio della mappa che riceve il dominio di Seichi, e solo quello;
- si deve poter cambiare servizio: tutto passa da `lib/sight-search.ts`.

**La richiesta parte dal browser, non dal server.** L'indirizzo da cui esce Vercel è di tanti: se un altro
abusasse del servizio, il rifiuto arriverebbe a Seichi.

### Che cosa si è imparato provandolo

Con 107 ricerche vere, salvate, su cui girano le prove:

- **I nomi si chiedono in italiano e in inglese** (`accept-language=it,en`): con il solo italiano, dove manca la
  traduzione, arrivano gli ideogrammi.
- **La stessa stazione torna fino a cinque volte**, e una via un tratto alla volta: si chiedono venti risultati e
  se ne mostrano cinque.
- **Chi cerca Asakusa vuole il quartiere**, non la sua fermata, il parcheggio né il condominio accanto. Questi si
  mostrano solo se non c'è altro.
- **Un nome italiano su sette non si trova**, e in inglese quasi sempre sì: Mercato di Nishiki, Padiglione d'oro,
  Foresta di bambù, Acquario di Osaka. Lo dice la schermata.

### Le decisioni

- **Il punto lo sceglie chi viaggia** fra quelli trovati, e il nome che ha scritto resta il suo. Una tappa fa il
  contrario: cambiando il testo perde il punto, perché lì il testo è il posto.
- **Un posto senza punto resta nell'elenco**, e la pagina dice chi manca. Non è un errore.
- **Da lontano i numeri delle tappe, da vicino i posti**, e lo zoom decide fra i due.
- **La mappa di una città è la stessa delle tappe**, che si apre già lì. Dalla mappa del viaggio ci si entra con un
  tocco o avvicinandosi, e Indietro riporta al viaggio.
- **Un giorno mostra la sua strada**: i posti uniti nell'ordine in cui si vedono. Non sono percorsi: quelli li
  calcola Google Maps.

Il prototipo aveva la mappa vera e le risposte vere di Nominatim, registrate. Approvato il 2026-12-29.

### Come è fatto

- `20261205_trip_sight_point`: due colonne su `trip_sights`. Va rilasciata **prima** del codice.
- `lib/sight-search.ts` cerca e legge le risposte; `lib/trip-sights-map.ts` ha i calcoli. Lo stato della mappa è
  uscito da `TripMap` in `useTripMap`; `TripSightHunt` è la ricerca, `TripMapSights` i segni e la città.
- La scena ha uno strato in più. Che cosa guardare glielo dice React con un'inquadratura (`Frame`); lei racconta
  dove l'hanno portata le dita.
- `/tappe/[stop]?mappa=<posto>` apre la pagina già sulla mappa, e il parametro se ne va prima che la mappa si apra.

### Trovato lavorandoci

- **La mappa aperta dalla riga restava vuota**, e così arrivando dalla pagina del viaggio. Lo schermo intero
  nasceva insieme alla card, e in React il `ref` di un elemento arriva dopo gli effetti di ciò che contiene: la
  misura della card non c'era ancora. Si è visto solo guardando l'app: tipi e lint erano verdi.
- **Messo un punto, il posto dopo si chiedeva due volte.** Ogni action riporta il dizionario come oggetto nuovo, e la
  ricerca lo aveva fra le dipendenze. Si è visto nel collaudo, leggendo le richieste vere una per una.
- **Il primo scatto della rotella non valeva**: `maplibre` (6.23) annuncia quel movimento senza l'evento che lo ha
  causato, come se la mappa si fosse mossa da sola, e il pannello non seguiva più ciò che si vede. Lo scenario
  passava o cadeva secondo i tempi. Adesso la rotella si ascolta (`map-gl.ts`).
- **Due numeri con lo stesso nome**: accanto a «6 posti da vedere» il pannello diceva «Da vedere · 4 posti», quelli
  sulla mappa.

### Trovato dalla revisione

- **Una città coi posti sparsi mostrava il suo numero e nessun posto.** Con Himeji fra quelli di Kyoto la si
  inquadra più lontano della soglia del cambio: adesso, guardando un'inquadratura, la soglia le viene incontro
  (`earlier()`).
- **Con una tappa sola il numero era quasi trasparente**: il viaggio si inquadrava prima di sapere che da vicino
  c'erano dei posti.
- **Nel giro fra due tappe vicine** i posti prendevano il posto di numeri e strada: finché un mezzo viaggia si
  vedono solo quelli.
- **Un ritorno della cronologia scarta ciò che Next sta facendo.** Togliere `?mappa=` alla chiusura annullava la
  pagina che si stava aprendo; e messo l'ultimo punto da dentro la mappa, il segno spariva e tornava.
- **Una piazza era un «Quartiere» e un sentiero una «Fermata»**, e il sentiero spariva dietro il caffè che ne
  porta il nome.
