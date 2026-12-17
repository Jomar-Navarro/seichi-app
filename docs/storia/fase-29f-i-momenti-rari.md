# Fase 29f — I momenti rari (#284)

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Cosa (2026-12-17)

Il sesto e ultimo pezzo della Fase 29 (#71), dalla scheda
`docs/design/schede/movimento.md` §4.8, §4.9 e §4.10 e dal prototipo approvato
«Seichi · Il movimento», da cui vengono tutte le misure. Nessuna migration,
nessuna dipendenza nuova.

- **L'ensō dell'obiettivo raggiunto** (`GoalSeal`, `seal-motion.ts`,
  `lib/seal.ts`): superato il traguardo, la barra arriva in fondo e l'ensō si
  disegna accanto alla cifra, nell'oro dei risparmi. Il disegno dura 1100 ms con
  la curva del disegno, dopo 460 ms tenuti a vuoto. Poi resta fermo, come un
  sigillo; aperta più tardi, la pagina lo mostra intero.
- **Lo sblocco** (`unlock-motion.ts`, `PinPad`, `AppLockScreen`): ogni cifra
  riempie il suo punto dal centro (180 ms). Con il PIN giusto i punti pulsano
  (300 ms), e dopo 290 ms il velo si scioglie: una sua copia sfuma e cresce del
  7% in 340 ms, mentre contenuto e barra in basso vengono avanti da
  `scale(.93)` in 560 ms.
- **Il tema** (`theme-motion.ts`, `lib/theme-reveal.ts`): il tema nuovo si
  allarga dal comando che l'ha scelto, un cerchio che arriva all'angolo più
  lontano in 560 ms, con la View Transition API del browser.
- Con il movimento ridotto: l'ensō compare in dissolvenza; lo sblocco è
  immediato e il velo sfuma in 180 ms; il tema cambia di colpo. Niente cambia
  posizione.

### Scelte fatte scrivendo

1. **L'ensō si disegna con una maschera.** Il marchio (`lib/enso.ts`) è un
   contorno pieno, non un tratto: non ha un `stroke` da scoprire. Lo scopre un
   tratto largo 17 lungo la sua linea mediana, dentro una `<mask>`, animato su
   `strokeDashoffset` con `pathLength` 100: la soluzione del prototipo.
2. **L'attesa è un fotogramma tenuto, non un `delay`.** Senza `fill` (regola 7),
   durante un `delay` si vedrebbe il sigillo intero, che poi sparirebbe per
   disegnarsi.
3. **Quando si disegna lo decide una funzione pura** (`advanceSeal`): solo per
   lo stesso obiettivo, e solo se il traguardo viene superato a pagina
   scoperta. Finché il pannello del movimento o la modifica dell'obiettivo sono
   aperti, l'intero blocco del progresso (barra, riga, scadenza, sigillo) resta
   quello di prima (regola 15): la risposta dell'action porta già la pagina
   rivalidata, e il traguardo sarebbe stato superato dietro il foglio. La
   modifica conta come gesto: abbassare il traguardo lo può superare.
4. **Il posto del sigillo c'è sempre**, vuoto finché il traguardo non è
   superato, nella pagina e nello scheletro. Comparendo, il sigillo stringeva la
   colonna della cifra di 68 px, e un importo lungo andava a capo proprio
   mentre l'ensō si disegnava (l'ha visto il `revisore`).
5. **Il velo vero resta per tutta la pulsazione**, ed è lui la garanzia del
   criterio «i dati non si vedono un istante prima». Smontato il velo, la copia
   entra nella pagina in un **microtask**: gira prima del disegno successivo,
   quindi non esiste un fotogramma scoperto. Lo scenario conta i fotogrammi
   senza copertura: zero; con la copia mostrata in un `setTimeout` di 50 ms,
   tre.
6. **L'uscita si anima solo se l'ha armata uno sblocco** (`armUnlockExit`):
   «Esci e azzera» smonta il velo con un redirect, e non deve animare niente.
7. **Il PIN giusto e l'app nascosta durante la pulsazione** (trovato dal
   `revisore`): su iOS il timer dei 290 ms restava congelato e scattava al
   ritorno, anche ore dopo, aprendo l'app senza chiedere il PIN, oltre la
   finestra di grazia. Ora, nascosta, l'app si sblocca subito: il PIN era
   giusto, e la finestra parte da lì, come succede col movimento ridotto.
8. **L'app che viene avanti cede a un foglio**: un foglio aperto nei 560 ms
   ferma l'animazione (`APP_FORWARD_ID`, `engagePage`), che non riscrive più
   l'origine messa da lui.
9. **La copia del velo riprende la fase degli aloni**: la loro animazione CSS
   infinita ripartiva da capo nella copia.
10. **Il tema con l'API del browser, non con `<ViewTransition>`** di React, come
    la scheda (§8) aveva previsto: l'animazione è un `clip-path` su
    `::view-transition-new(root)`, e il CSS toglie la dissolvenza predefinita.
    Le coordinate sono in pixel della finestra: qui non si divide per lo zoom
    degli schermi grandi (#261), al contrario di chi scrive uno `style` dentro
    `.app-scale`. Si anima solo un gesto con il suo comando che cambia davvero
    il tema risolto: scegliere «Sistema» sullo stesso tema, o il sistema che
    cambia da sé, non animano. Per 560 ms la pagina non risponde ai tocchi,
    accettato per un momento raro.

### Il metodo

- Tre `esecutore` in parallelo, su file disgiunti, uno per momento, con le
  misure del prototipo nella consegna; l'orchestratore ha riletto ogni diff e
  committato un pezzo alla volta. Una correzione sua prima del primo commit: il
  ref `drawn` di `GoalSeal`.
- Un quarto `esecutore` ha scritto gli scenari con le controprove; in
  parallelo un `revisore` ha letto i tre commit. Le sue correzioni sono
  arrivate dopo gli scenari, ognuna con uno scenario suo visto rosso sul codice
  di prima.
- La correzione dello spazio del sigillo ha fatto cadere
  `scheletro-dettaglio.spec.ts` (la cifra larga 266 contro 334 dello
  scheletro): lo scheletro ha avuto lo stesso posto vuoto (regola 21).
- Un rosso diagnosticato prima di correggere: lo scenario dell'app nascosta
  leggeva `innerText`, che vede anche la copia del velo che sfuma, con gli
  stessi testi. Aveva torto lo scenario; la sua controprova è stata rifatta.

### Come è stato collaudato

- **Unitari**: `lib/seal.test.ts` (9: quando si disegna, lo stesso obiettivo,
  la copertura, il sigillo perso) e `lib/theme-reveal.test.ts` (3: il cerchio
  dal comando al centro, in un angolo, fuori dalla finestra).
- **`tests/e2e/momenti-rari.spec.ts`**, 17 scenari: l'ensō (fermo
  all'apertura, nessun sigillo senza traguardo, il disegno solo a pannello
  chiuso, nessun nuovo disegno tornando con Indietro, nessun sigillo sotto il
  traguardo, la colonna della cifra che non si stringe, la dissolvenza col
  movimento ridotto); lo sblocco (i punti, il velo vero per la pulsazione e
  zero fotogrammi scoperti, l'app nascosta durante la pulsazione, il PIN
  sbagliato com'era, il movimento ridotto); il tema (il cerchio dal chip e
  dall'interruttore, «Sistema» sullo stesso tema, un browser senza l'API, il
  movimento ridotto).
- **Controprove**, ognuna con la build rifatta e lo scenario visto rosso per la
  ragione prevista: congelamento tolto; disegno all'apertura; movimento
  ridotto ignorato (ensō, sblocco, tema); sblocco senza pulsazione; copia in un
  `setTimeout`; punti senza animazione; scossa tolta; cerchio al centro della
  finestra; transizione anche senza cambio di tema; posto del sigillo
  condizionato; ascolto della visibilità tolto.
- **Senza controprova, detto nello spec**: il ref `drawn` di `GoalSeal`.
  Togliendolo lo scenario resta verde, perché con Indietro Next rimonta la
  pagina intera; resta come difesa per una pagina tenuta montata. E il browser
  senza `startViewTransition`, che nessuna mutazione sensata fa cadere.
- La suite intera: 192 verdi. Gli screenshot a metà movimento, nei due temi,
  hanno mostrato l'ensō a metà tratto, il cerchio del tema che parte dal chip e
  il velo intero durante la pulsazione.
- **Da provare sul telefono vero**, con l'uso: l'ensō in Safari (WebKit può non
  ridisegnare un elemento quando cambia solo la sua maschera), lo sblocco con
  «Riduci movimento» acceso, la fluidità dell'app che viene avanti.
