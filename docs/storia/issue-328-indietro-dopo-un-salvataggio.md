# #328 e #316 — la voce di un pannello chiuso si toglie sempre, e una volta sola

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva (2026-12-24)

Due difetti di `useCloseOnBack.ts`, uno il contrario dell'altro:

- **#328, una voce che resta.** Dopo un salvataggio il primo Indietro non faceva
  niente. La risposta di una server action fa riscrivere a Next la voce corrente
  col pannello ancora aperto, e il segno (`seichiDepth`) spariva: alla chiusura
  la voce sembrava della pagina, e nessuno la toglieva.
- **#316, una voce tolta sotto i piedi.** Un pannello aperto mentre l'altro si
  chiudeva si richiudeva da solo. `history.go()` è asincrono: il nuovo trovava la
  voce del vecchio ancora lì, la prendeva per sua, e all'arrivo del passo non
  c'era più.

### Com'è fatto

- **La voce corrente si ricorda anche fuori dalla voce** (`here`), insieme al suo
  indirizzo. Il segno, quando c'è, comanda; senza, vale il ricordo, ma solo
  finché l'indirizzo è lo stesso. Una navigazione partita col pannello aperto ha
  una voce sua, e toglierla vorrebbe dire annullarla.
- **Con un passo in volo non si legge e non si tocca niente** (`stepping`). Al
  suo arrivo si riconta: chi si è aperto nel frattempo riceve la sua voce, chi si
  è già richiuso non ne ha bisogno. Quel passo non chiude chi non aveva ancora
  una voce.
- **Una funzione sola dà e toglie le voci**, `sync()`, in un microtask dopo ogni
  apertura e ogni chiusura. Prima l'apertura spingeva la sua nell'effetto e solo
  la chiusura aspettava: erano due strade, e si sorpassavano.
- L'ascoltatore del `popstate` resta anche a pannelli chiusi, perché un passo
  arriva dopo l'ultima chiusura.

Scartato: rimettere il segno al momento di chiudere, come fa `remarkBelow()`
prima di aprire. Alla chiusura non si sa più se la voce corrente è quella del
pannello o quella di una pagina nuova, ed è proprio ciò che il segno diceva.

### Ciò che la correzione poteva rompere

Dopo un salvataggio ora c'è un vero passo indietro, che prima mancava. Guardati
uno per uno:

- **i numeri**: il ritorno ripristina la pagina com'era salvata nella cronologia,
  e la home poteva tornare al flusso di prima. Non succede, e lo scenario lo
  controlla subito e dopo quasi un secondo;
- **chi chiude e naviga**: `whenModalEntryGone()` si risolveva all'istante se il
  segno mancava, e la voce restava appesa sotto la pagina nuova. Ora aspetta
  davvero. Tutti i pannelli che navigano la chiamano già; la campanella no, ma è
  una tendina e una voce non ce l'ha;
- **il `router.refresh()` chiesto prima di chiudere**: il passo arriva al router
  come un ritorno, e Next scarta un refresh ancora in volo senza rifarlo. Non si
  perde niente, perché ogni action che scrive dati mostrati sotto un pannello
  chiama `revalidatePath`, e la sua risposta porta già la pagina nuova.
  Controllate una per una.

### Trovato dalla revisione

`whenModalEntryGone()` si risolveva al primo `popstate`. Chiudendo il visore di una
ricevuta e, un attimo dopo, il pannello sotto, i passi sono due: il secondo parte
quando arriva il primo, e scartava la navigazione chiesta lì. Ora a ogni passo
guarda se in cima c'è ancora una voce nostra.

⚠️ E la correzione ne portava un altro, trovato rileggendola: dalla mappa a tutto
schermo «Registra la spesa dell'alloggio» chiude il pannello della tappa, ma sotto
resta la mappa con la sua voce. Aspettare la pagina voleva dire aspettare la rete
di un secondo, coi tocchi fermi. `beforeNextPanel()` ora aspetta la voce del
pannello chiuso, non tutte; chi naviga le aspetta tutte, come prima.

### Il collaudo

`tests/e2e/indietro.spec.ts`, quattro scenari nuovi:

1. dopo un salvataggio basta un Indietro, in home e nelle tappe di un viaggio;
2. una navigazione partita col pannello aperto non viene annullata;
3. un pannello aperto mentre l'altro si chiude resta, con una voce sola, e
   Indietro chiude solo lui; anche uno sopra l'altro. I tocchi partono dentro la
   pagina, dopo la richiesta del passo e senza mai cedere il turno: a mano la
   finestra dura pochi millisecondi;
4. chiusi in due momenti il visore e il pannello sotto, la pagina chiesta si apre.

E in `viaggi-mappa.spec.ts`: dalla mappa a tutto schermo la spesa dell'alloggio si
apre subito, con la rete allungata a mezzo minuto perché non sia lei ad aprirla.

Lo scenario «riaprendo mentre esce» di `foglio.spec.ts` aspettava la fine della
chiusura per non cadere nella #316: ora riapre subito.

Controprove, ciascuna con la sua build, e ognuna cade nel punto del suo difetto:

- `historyDepth()` che guarda solo il segno, com'era prima: dopo il salvataggio la
  cronologia resta una voce più avanti;
- il ricordo che non guarda l'indirizzo: dalla pagina nuova si torna da soli a
  quella di prima;
- `sync()` che non aspetta il passo in volo: il pannello appena aperto sparisce;
- `whenModalEntryGone()` che si ferma al primo passo: la pagina della regola non si apre;
- `beforeNextPanel()` che aspetta la voce della pagina: la spesa dell'alloggio non si apre.
