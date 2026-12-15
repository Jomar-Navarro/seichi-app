# Fase 29d — Dalla riga al dettaglio (#282)

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Cosa (2026-12-15)

Il quarto pezzo della Fase 29 (#71), dalla scheda `docs/design/schede/movimento.md`
§4.3: un conto o un obiettivo si apre dalla sua riga, e il nome e la cifra fanno il
viaggio fino alla testata, e tornano al loro posto. Nessuna migration, nessuna
dipendenza nuova.

- **Gli scheletri del dettaglio** (`app/(main)/conti/[id]/loading.tsx`,
  `risparmi/[id]/loading.tsx`, `AccountDetailSkeleton`, `GoalDetailSkeleton`):
  prima il tocco su una riga non cambiava niente finché il server non
  rispondeva. Ora lo scheletro compare subito e sa già nome e cifra della riga
  toccata (`journeyPreview` nello store), con testata e vetro esattamente dove li
  mette la pagina vera: anche un «Modifica» invisibile, o il nome di un obiettivo
  andava a capo in un altro punto.
- **Il viaggio** (`components/UI/journey-motion.ts`, la matematica in
  `lib/journey.ts`): al tocco, nome e cifra della riga si staccano in copie che
  volano verso la testata; quando la testata vera compare, la meta si corregge da
  dove le copie si trovano. Il ritorno, dalla freccia o da Indietro del sistema,
  rifà la strada fino alla riga; a metà andata si inverte da dov'è.
- **Mai** con il movimento ridotto, mai dalla lista accanto alla pagina (da
  1280), mai quando è il sistema ad animare il ritorno (il gesto dal bordo di
  iOS, `hasUAVisualTransition`).

### Scelte fatte scrivendo

1. **Non `<ViewTransition>` di React**, che Next 16 integra già
   (`node_modules/next/dist/docs/app/guides/view-transitions.md`). Non anima
   Indietro (né il tasto né il gesto, che passano dalla cronologia), non si
   interrompe (lo strato del browser cattura i tocchi), e forma la coppia solo se
   la pagina d'arrivo è nello stesso commit della navigazione: con uno scheletro
   in mezzo, niente viaggio. Tre criteri della issue su tre. Il viaggio è quindi
   fatto a mano, come la copia del foglio della 29b.
2. **Due copie che si incrociano, non una che si ingrandisce.** Riga e testata
   hanno corpo, interlinea e taglio diversi (la riga tronca, la testata del
   goal va a capo; la riga scrive «1.234,56 €», la testata «€ 1.234» con i
   centesimi a parte): una copia sola atterrava a qualche pixel dal testo vero e
   scattava allo scambio. Entrambe seguono uno stesso posto (l'angolo in alto a
   sinistra delle LETTERE, dopo padding e mezza interlinea, e il corpo come
   altezza), e l'incrocio dipende dal posto, non dal tempo: una corsa interrotta
   riparte dall'opacità in cui si trovava.
3. **Una molla per asse** (`lib/spring.ts`): la meta cambia mentre si corre
   (prevista → scheletro → pagina; al ritorno, la riga vera), e una molla riparte
   da posizione e velocità di adesso.
4. **Si parte verso una previsione**: dove stava la testata all'ultimo arrivo
   nella stessa lista, o la prima volta il titolo e la cifra grande della pagina
   di partenza. Il criterio vuole il viaggio al tocco, non all'arrivo.
5. **Il vetro non si trasforma**: la riga non ne ha uno (sta in un gruppo di
   pietra), quindi non c'è un vetro della riga che diventi quello della testata.
   **Il resto della pagina non sfuma**: compare con lo scheletro, dietro le copie.
   Le righe dei conti archiviati non viaggiano (il link è solo su icona e nome).
6. **L'anteprima la consuma la pagina vera** all'arrivo, come la goccia: tenuta,
   un'apertura più tardi da un altro link mostrava nello scheletro un saldo
   superato. Se la pagina vera non arriva (una pagina d'errore) l'anteprima
   scade da sola dopo 15 s, e lo scheletro la legge al montaggio, così una
   navigazione lenta non perde il nome. Una sola partenza resta in memoria, per
   il ritorno.

### Difetti trovati

Dal collaudo sul server di sviluppo, con le misure fotogramma per fotogramma:
- **Il ritorno volava in (0,0) con altezza zero.** Next tiene montata la pagina
  lasciata, nascosta con `display: none`: la riga della lista c'era già, e una
  meta nascosta misura zero. Le mete contano solo se visibili (`shown()`).
  ⚠️ Visto solo in sviluppo: sulla build di produzione la controprova (togliere
  il controllo) non fa cadere nessuno scenario, perché lì la pagina lasciata non
  resta nel DOM. La difesa resta.
- **Indietro del sistema dopo l'arrivo non animava.** Al `popstate` il dettaglio
  è già tolto, anche ascoltando in cattura (la prima ipotesi, sbagliata): Next 16
  risponde all'evento `navigate` della Navigation API, che arriva prima e porta
  la destinazione. Si ascolta quello.
- **Il nome spariva a metà strada** con uno scheletro senza anteprima: la copia
  di un titolo vuoto. La copia della testata si rifà da ogni elemento nuovo.
- **La prima previsione della cifra puntava in alto a sinistra**: un
  `.text-hero` nascosto.

Dalla revisione indipendente (sette, tutti corretti tranne uno):
- **Copie sospese sopra un'altra pagina** se si tocca un'altra voce della barra
  durante il volo (lo scenario 9, rosso prima: 470-950 ms). Neppure l'evento
  `navigate` basta: Next scrive l'URL nella cronologia solo a pagina pronta.
  L'inizio di una navigazione lo dice `onRouterTransitionStart`, ora inoltrato da
  `lib/last-navigation.ts` (`onNavigationStart`).
- una meta trovata che sparisce senza una nuova riarma la rinuncia;
- l'anteprima che non scadeva (sopra, scelta 6), e le partenze in memoria;
- **le cifre che girano** scrivono anch'esse l'opacità inline sulla cifra grande:
  finendo, la toglievano mentre la copia volava. Gli originali si nascondono con
  un attributo (`data-journey-hidden`);
- Cmd/Ctrl-clic sulla freccia faceva partire un ritorno;
- la meta non si rimisurava se la pagina scorreva (Next riporta in cima
  all'andata e ripristina lo scorrimento al ritorno);
- Indietro che chiude un pannello del dettaglio troncava il volo.
- Non corretto: una meta misurata durante l'ingresso della pagina (`template.tsx`).
  Il template si rimonta solo cambiando pagina di primo livello, non da `/conti`
  a `/conti/[id]`, e il collaudo misura l'atterraggio esatto.

Dalla code review prima della PR:
- **Il conto archiviato dal dettaglio** non ha più una riga fra gli attivi, ma
  la sua partenza era ancora in memoria: la freccia faceva volare le copie verso
  il posto vecchio, sospese un secondo e mezzo fino alla resa. Archiviato, la
  partenza si dimentica (`forgetDeparture`, scenario 11, controprova vista rossa).
- **L'anteprima posata e mai consumata**: il tocco sulla riga della pagina già
  aperta (la colonna accanto, sul computer) e la pagina d'errore. La riga della
  pagina aperta non la posa più, e l'anteprima scade.
- Quattro rilievi sui hook degli agenti: `NotebookEdit` passava senza
  controllo, l'eccezione dei temporanei guardava le parole (`# temp`) e non i
  percorsi, la sola lettura bloccava `rg install` e `git tag -l`, il conto dei
  rinvii non ripartiva. Provati su 26 casi, con la guardia di prima che ne
  sbaglia 10.

### Come è stato collaudato

- `lib/journey.test.ts`: 22 prove, con due mutazioni viste rosse (la velocità
  perduta al cambio di meta, l'incrocio misurato sul tempo).
- `tests/e2e/scheletro-dettaglio.spec.ts`: 5 scenari (nome e cifra nello
  scheletro, posizioni identiche alla pagina, l'anteprima di un altro), con le
  controprove.
- `tests/e2e/riga-al-dettaglio.spec.ts`: 10 scenari (andata, partenza al tocco
  con la risposta trattenuta, ritorno dalla freccia e da Indietro, inversione
  senza salti, movimento ridotto, lista accanto, un'altra voce della barra in
  volo, una seconda andata), con le controprove; 50 su 50 ripetuti sotto carico.
- Il collaudo sull'app vera con un account usa e getta (`collauda-app`):
  andata, ritorno, le cinque interruzioni, obiettivi, 1100 e 1440 px.
- **Non provato qui**: il gesto dal bordo di iOS (`hasUAVisualTransition` non si
  simula senza schermo) e la fluidità su un telefono vero: li prova Jomar.

### Il metodo

Il secondo giro del metodo dell'orchestratore, migliorato dopo una ricerca sulle
indicazioni di Anthropic (gli agenti non migliorano le risposte: servono a
isolare output lunghi, a lavorare in parallelo e a guardare con occhi nuovi).
- **Hook per gli agenti** (`.claude/hooks/`): il perimetro dei file
  dell'esecutore, la sola lettura anche da shell, e `tsc` più lint prima di
  chiudere. ⚠️ Nella sessione in cui sono nati non sono stati caricati (le
  definizioni degli agenti si leggono all'avvio): la prova dal vivo l'ha detto,
  e solo perché c'era. E un hook che si rompe esce con 1, che non blocca: la
  guardia ora blocca a ogni suo errore.
- **Il nucleo con stato e tempi l'ha scritto l'orchestratore**, test prima; agli
  agenti la mappa, gli scheletri, gli scenari con le controprove (le build lunghe)
  e la revisione. Entrambi i pezzi consegnati erano buoni (una correzione di una
  riga); la revisione ha trovato sette difetti, tre certi.

### Trappole delle prove

- **Trattenere una navigazione client**: si ferma il GET con `rsc: 1` e senza
  `next-router-prefetch` (`hold()` negli spec della 29d). `openHeld()` è per i
  caricamenti completi.
- **A velocità di punta un fotogramma fa 22-35 px** senza che l'app sbagli: un
  «nessun salto» si misura intorno al punto di svolta, confrontato con
  un'andata senza interruzioni.
- **Una controprova di una difesa che dipende da sviluppo o produzione** si fa
  dove il difetto esiste: qui `shown()` si dimostra solo sul server di sviluppo.
