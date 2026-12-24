# Viaggi, il nucleo — #305 (e il mockup, #304)

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva

In un viaggio di gruppo le spese le paga ora uno ora l'altro. Registrate come spese
normali, una cena da € 60,00 per tre pesa sul budget per 60, e segnare i 40 che
rientrano come entrata falsa anche le entrate. La #303 raccoglie il progetto; questo è
il primo pezzo che si può usare: creare un viaggio, dividere le spese, sapere chi deve
quanto a chi, rimborsarsi, chiudere.

### Le decisioni (Jomar, 2026-12-22)

1. **Quote diverse subito**, non in un secondo momento.
2. **Due elenchi di valute**: quello del profilo resta di cinque, quello dei viaggi è lungo.
3. **«Nuova spesa» nella variante A**, due file di chip coi nomi. Scartata la B, una riga
   per persona: più lunga, e con gli importi diversi le colonne si stringono.
4. **In Movimenti, su tutti i conti, solo la mia parte**; guardando il conto da cui si è
   pagato, l'importo intero, o il suo saldo non si spiegherebbe.
5. **Tappe e mappa restano nel progetto**, dopo contanti e budget. La mappa ha due scelte
   distinte: il tipo (Mappa, Satellite, Rilievo, Trasporti) e il modo di spostarsi.

### Il conto collegato

Il cuore è un conto che l'utente non gestisce: il suo saldo è la posizione verso il
gruppo. Così non serve un terzo tipo di movimento, e ogni numero dell'app resta giusto
da sé. Il prezzo è che ogni lettore di conti e di movimenti scritto prima andava
rivisto: l'elenco è in `modello.md`, § 6.

### Cosa ha trovato la revisione del nucleo

- **Le funzioni non bastavano.** Con la RLS sola, una scrittura diretta sulle tabelle
  lasciava una spesa senza i suoi movimenti. Ora un trigger rifiuta ciò che non passa
  dalle funzioni (`seichi.trip_write`).
- **Eliminare una categoria** avrebbe portato via in cascata la mia parte, lasciando la
  spesa: i movimenti di viaggio restano, senza categoria.
- **Riaprire un viaggio dopo un cambio di valuta** avrebbe mescolato due valute negli
  stessi importi: `trips.home_currency` ricorda quella di allora, e la riapertura si
  rifiuta (`SR413`).
- **Una ricevuta su un movimento di viaggio** sarebbe rimasta orfana nello Storage: si
  rifiuta.
- **L'import avvisava e basta.** Ora la riga che sembra già registrata si salta, con una
  casella per tenerla.

### Cosa hanno trovato le schermate

- **La colazione in Giappone finiva a ieri.** Le liste leggono il giorno dalla stringa del
  database, in UTC: alle 8 di Tokyo è ancora il giorno prima. `sameDayInstant()` salva
  l'ora vera se il giorno coincide, se no un'ora di quel giorno che coincide.
- **Un pannello aperto dall'indirizzo era inerte.** Con `?spesa=` a pagina ricaricata il
  pannello si montava durante l'idratazione, rendeva inerte tutto il resto e poi si
  spostava nello strato dei pannelli, che era nel resto. Si vedeva e non si poteva
  toccare. ⚠️ Era così anche in produzione, per `?regola=` in Ricorrenti (#222): lo
  scenario di allora arrivava al pannello solo con una navigazione, mai ricaricando.
- **«Elimina viaggio» alta zero.** Un gruppo che ritaglia (`overflow-hidden`), figlio
  diretto di un pannello alto quanto lo schermo, si stringe: ci vuole un contenitore.

### Cosa ha trovato la revisione delle schermate

- **Un pannello chiuso mentre salva** chiudeva, a salvataggio finito, quello aperto dopo, e
  la spesa che si stava scrivendo andava persa.
- **Il conto proposto valeva prima che i conti arrivassero**: archiviato nel frattempo, la
  spesa ci finiva senza che nessuno l'avesse visto. Era la regola della #150, scritta nel
  form del movimento e non nel suo gemello.
- **«Assegnati tutti» col bottone spento**: la somma tornava, ma una persona con la spunta
  non aveva la sua parte. Ora la frase dice cosa manca.
- **I testi sotto gli euro** parlavano dell'«ultima spesa» correggendo quella stessa, e di un
  addebito mio quando pagava un altro.
- **Una spesa in una terza valuta** perdeva la sua al primo tocco su «Scrivi in…».

Una spesa nuova si scrive nella valuta del viaggio o in quella del profilo: sceglierne una
terza arriva con la #307 (`fase-viaggi-valute`). Fino ad allora, per uno scalo si cambia la valuta del viaggio e
poi la si rimette: le spese già scritte tengono la loro.

### Cosa è diverso dalle tavole

- «Dal» e «Al» stanno uno sotto l'altro: il calendario si apre nella larghezza del campo,
  e in mezza colonna non ci sta.
- Gli euro proposti dicono «come l'ultima spesa»: il cambio del giorno è un altro pezzo.
- Fra i conti da cui pagare non c'è il saldo.
- Le due colonne del computer compaiono quando la pagina accanto all'elenco è larga almeno
  640, cioè da circa 1440 di finestra.

### Collaudo

- `supabase/tests/viaggi.test.sql`: le invarianti del modello, il secondo utente, le
  scritture dirette. Quindici mutazioni delle difese, ognuna fa cadere le prove attese.
- `lib/trips.test.ts`, `lib/trip-money.test.ts`: gli stessi casi di divisione del database.
- `tests/e2e/viaggi-protezioni.spec.ts`: il resto dell'app. `tests/e2e/viaggi.spec.ts`: le
  schermate, e il caso di prova del modello confrontato fra quattro pagine.

Le controprove stanno nei commenti dei due file. Le invarianti 6 e 7 del modello parlano
dei contanti cambiati, e arrivano con la #306.
