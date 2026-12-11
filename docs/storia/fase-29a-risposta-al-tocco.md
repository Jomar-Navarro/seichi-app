# Fase 29a — La risposta al tocco (#279)

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Cosa (2026-12-11)

Il primo pezzo della Fase 29 (#71). Le fonti: `docs/design/schede/movimento.md`,
il prototipo «Seichi · Il movimento», D27 e D28 della v2. Nessuna migration,
nessuna dipendenza nuova.

- **La voce toccata si accende subito**, e il fondo ci scivola sopra: barra in
  basso e barra laterale (`Pebble`, `useNavTarget`). Prima, finché il server non
  rispondeva, toccando una voce non cambiava niente.
- **I bottoni rientrano sotto il dito**: i pieni e i chip del 3%, il «+» e quelli
  di sola icona del 10 (`press`, `press-small`). L'opacità al tocco è una sola,
  70; erano tre.
- **La pagina nuova prende corpo in 300 ms** dopo un tocco (`template.tsx`), e il
  titolo c'è da subito.
- **Le misure in un posto solo**: le transizioni senza durata scritta valgono 120
  ms, con una curva che parte subito.
- **La molla** (`lib/spring.ts`): una funzione pura, con i suoi test. Servirà al
  trascinamento dei pannelli (29b).

### Come si è arrivati al progetto

La prima proposta era un questionario: otto scelte fra «poco» e «niente». Jomar:
«Non mi fa impazzire. Vorrei che l'app avesse un'esperienza premium». La seconda
parte da un'idea sola, «carta, vetro, inchiostro», con dieci momenti già fatti da
toccare e due domande sole. Prima di rifarla sono state cercate guide sul
movimento: nove, lette per intero e di solo testo, installate sul computer e non
nel repo. Scartate quella di GSAP (vuole la sua libreria) e una che portava con sé
degli script.

### Scelte fatte scrivendo

- **`useOptimistic`, non uno stato da spegnere.** La voce scelta vale finché dura
  la navigazione, e se porta altrove o ne parte un'altra torna da sé a dire la
  verità. Per questo la navigazione parte da `onNavigate`, dentro la stessa
  transizione, e non dal `<Link>`. È lo schema del periodo di Analisi (30j).
- **Senza rete il ciottolo resta sulla voce scelta.** Non è un difetto: Next
  (`experimental.useOffline`) riprova finché la connessione torna, e poi la pagina
  arriva. Verificato trattenendo le richieste.
- **`aria-current` resta sulla pagina vera.** Uno screen reader che leggesse
  «pagina corrente» prima dell'arrivo direbbe una cosa falsa.
- **Il ciottolo è fatto di tre pezzi** che si muovono con `transform`: i due
  estremi e un rettangolo fra i loro centri. Nel prototipo era un `clip-path`, che
  si ridisegna a ogni fotogramma sul filo principale; nell'app, in quel momento,
  il filo principale monta la pagina nuova. Si può perché `--selected` è pieno nei
  due temi.
- **I fotogrammi della molla si calcolano tutti prima** e si danno a
  `element.animate()`. Un ciclo in `requestAnimationFrame` si fermerebbe insieme a
  React. Interrotta, la molla si interroga al tempo trascorso e riparte da lì.
- **Il testo non si accende al passaggio del ciottolo**, come nel prototipo:
  avrebbe voluto una seconda copia delle voci. Si accende al tocco; la differenza
  dura due decimi di secondo.
- **`onRouterTransitionStart`** (`instrumentation-client.ts`) dice se una
  navigazione è in avanti o dalla cronologia. Tornando indietro la pagina non si
  anima: su iOS si sommerebbe al gesto dal bordo.
- **`template.tsx`**, e non un effetto sul percorso: Next lo rimonta quando cambia
  la pagina di primo livello, e non passando dalla lista al dettaglio, che avrà il
  suo movimento (29d), né cambiando periodo.
- **Il periodo di Analisi non scivola ancora.** Nel prototipo era un segmentato,
  nell'app è una riga di chip di larghezze diverse: si decide con Analisi (29e).

### Difetti trovati guardando

- **I dati arrivati a metà ingresso comparivano di colpo.** Si animavano i nodi
  dello scheletro, e in Conti il contenuto vero li sostituiva dopo pochi
  millesimi. Ora chi arriva prosegue dallo stesso punto. Nessuno scenario lo
  vedeva: si è visto nella striscia di fotogrammi al rallentatore.
- **La barra dei progressi cambiava larghezza**, l'unica animazione dell'app che
  faceva ricalcolare la pagina a ogni fotogramma. Ora si sposta; a schermo è
  uguale.
- **Un pannello aperto mentre la pagina entra si muoveva con lei** (code review).
  I pannelli sono `fixed`, ma stanno accanto ai blocchi della pagina: l'ingresso
  prendeva anche loro. Ora `belowTitle()` li lascia stare. Le altre cinque
  segnalazioni, verificate una per una, erano infondate o innocue.

### Come è stato collaudato

- **Sette scenari** (`tests/e2e/risposta.spec.ts`) e otto test della molla.
- **Controprove**: tolte una alla volta le difese (la voce dal solo percorso, la
  ripartenza dalla posizione, il controllo su `lastNavigation()`, il
  `MutationObserver`, il salto dei `fixed`, il rientro del «+», il movimento
  ridotto nei due posti),
  sono caduti gli scenari attesi e nessun altro.
- **Nel motore di Safari e in Firefox**, a mano, con la larghezza di un telefono.
- **Non provato su un iPhone vero.**

### Trappole delle prove

- **In WebKit, su `http://localhost`, la sessione non si conserva**: i suoi cookie
  sono `Secure`. Si entra da un altro browser e si passano i cookie senza quel
  segno.
- **React disegna la scelta in un microtask dopo il clic.** Rallentando le
  animazioni subito dopo `click()` si rallenta quella vecchia, e quella nuova corre
  a velocità piena: sembrava un salto del ciottolo.
- **`page.clock` ferma l'orologio di JavaScript, non le animazioni**: chiedere
  `getAnimations()` dopo un'attesa dà una risposta che dipende dalla macchina. Si
  registrano le chiamate a `animate()`.
- **Anche i dati, non solo il titolo.** Nella suite intera è caduto «tornando
  indietro»: le animazioni registrate erano quelle di Obiettivi, i cui dati erano
  arrivati dopo la lettura del registro. Prima di svuotarlo si aspetta il
  contenuto della pagina.
- **Con `page.clock` fermo i dati non arrivano mai a schermo**: React li mostra
  con un timer. In quella prova un pannello vero non si può aprire, e al suo posto
  c'è un nodo `fixed`.
