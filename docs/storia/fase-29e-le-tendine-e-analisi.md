# Fase 29e — Le tendine e Analisi (#283)

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Cosa (2026-12-15)

Il quinto pezzo della Fase 29 (#71), dalla scheda `docs/design/schede/movimento.md`
§4.6 e §4.7 e dal prototipo approvato «Seichi · Il movimento». Nessuna migration,
nessuna dipendenza nuova.

- **Le tendine nascono dal comando** (`MenuSurface`, `menu-motion.ts`,
  `lib/menu-origin.ts`): crescono del 10% dal bordo del comando che le ha
  aperte mettendosi a fuoco, in 240 ms, e sono opache già a un quinto del
  tempo; chiudendo, una copia esce in 130 ms verso lo stesso punto, mentre la
  tendina vera è già smontata e il fuoco già tornato. Riaperta mentre esce,
  riprende la copia da dov'era. Sono nove: la scelta di un filtro
  (`ChoiceMenu`, anche dentro `SelectField`), le righe delle impostazioni
  (`RowMenu`), il conto, le notifiche, le due del profilo, le due di `Select`, il
  calendario. Il velo scuro del conto e delle notifiche entra ed esce con loro.
- **Le colonne di Analisi sono ferme all'apertura** e passano dall'altezza
  vecchia alla nuova quando cambia il periodo (`column-motion.ts`,
  `lib/columns.ts`): ognuna parte dall'altezza che il grafico aveva sotto il
  suo centro, in fila da sinistra.
- **La fascia segue il dito**: una sola, che scivola con la molla; tenendo il
  dito sul grafico e scorrendo di lato la lettura cambia di colpo, colonna per
  colonna.
- **Il fondo del periodo scivola** fra i chip (`ChipPebble`).
- Con il movimento ridotto le tendine sfumano soltanto, e tutto il resto passa
  di colpo.

### Scelte fatte scrivendo

1. **Il periodo scivola, e i chip restano chip.** La scheda (§4.4) rimandava
   qui la scelta, perché il prototipo aveva un segmentato e l'app una riga di
   chip di larghezze diverse. Tre strade proposte a Jomar: il fondo che scivola
   (scelta), restare com'era, diventare un segmentato (cambiava l'aspetto della
   pagina, non solo il movimento). Il ciottolo della barra (`Pebble`) misura in
   voci uguali; `ChipPebble` misura in pixel, con gli stessi tre pezzi mossi solo
   da `transform` e le stesse due molle.
   - Sta **sopra** i fondi dei chip e **sotto** le scritte: i chip sono pietra
     piena, e un fondo che passasse sotto di loro si vedrebbe solo nei varchi.
   - Disegna anche l'anello del chip scelto (i tondi per intero, il rettangolo
     sopra e sotto), e a riposo è identico a `surface-selected`: il chip scelto
     resta pietra sotto di lui.
   - Il chip scelto non rientra sotto il dito: un chip che si trasforma diventa
     un livello a sé, e il suo fondo coprirebbe il ciottolo. Toccarlo non fa
     niente, è già scelto.
   - Finché la riga non è misurata (il primo disegno dal server) il chip scelto
     si disegna da sé; poi la riga è segnata `data-chip-pebble="ready"`.
2. **Un guscio solo per nove tendine.** Ognuna aveva il suo guscio scritto a
   mano, quasi sempre con fondo e ombra sul guscio e il vetro dentro. Un'opacità
   sul guscio lo farebbe diventare la radice del `backdrop-filter` del vetro, che
   per tutta la dissolvenza non sfocherebbe niente (29b). `MenuSurface` tiene
   materiale, vetro e contenuto su strati propri, che sfumano ognuno per sé; a
   crescere è il guscio, e una scala non stacca il vetro. Il vetro sfoca anche lo
   strato del materiale, che sta sotto di lui come prima ci stava il fondo del
   guscio: a schermo la tendina è la stessa.
3. **La messa a fuoco è sul contenuto, mai sul vetro**: un filtro sul vetro ne
   sfocherebbe anche i bordi. Ripresa al volo, una tendina è già a fuoco.
4. **Recharts non anima più.** Con `"auto"` animava al montaggio, cioè proprio
   la crescita che la scheda toglie, e la `key` del periodo lo rimontava a ogni
   cambio. Ora il grafico resta montato e riceve `scope` (il periodo): la
   lettura torna al periodo in corso come faceva la `key`, e le colonne si
   muovono da sé, con una scala dal basso che non tocca la geometria di
   Recharts.
5. **Recharts disegna i dati nuovi un commit dopo** (li riceve in un effetto,
   `ChartDataContextProvider`). Una colonna si registra solo quando disegna il
   dato del periodo mostrato: il dato è lo stesso oggetto di `columns`
   (`fresh`). E se la sua altezza cambia ancora entro un secondo e mezzo dal
   cambio (la scala che arriva dopo i dati), continua da dove si trova.
6. **Interrotto a metà, un cambio riparte dall'altezza a schermo**: quella
   registrata per la scala che l'animazione ha in quel momento. La scala si
   legge dall'animazione (`getComputedTiming().progress`), non dallo stile:
   al cambio Recharts ha già smontato le colonne vecchie, e un elemento staccato
   non ha stile. La prima stesura lo leggeva dallo stile, e l'interrotto
   ripartiva dall'altezza piena del periodo lasciato: l'ha trovato lo scenario,
   non la prova a mano. Un movimento salvato molto dopo, nello stesso periodo,
   cambia l'altezza di colpo.
7. **Il conto non muove le colonne**, solo il periodo, come dice la scheda. La
   prima stesura metteva anche il conto in `scope`, ma il `Suspense` della pagina
   ha il conto per `key`: cambiandolo torna lo scheletro e il grafico rinasce
   fermo. La `key` resta, perché senza si vedrebbero i numeri del conto di prima
   sotto il nome del nuovo; il conto è uscito da `scope`, e la storia e i
   commenti che dicevano il contrario sono stati corretti (l'ha visto il
   `revisore`, Jomar ha scelto).
8. **Il dito**: il grafico è `touch-action: pan-y`, così in verticale la pagina
   scorre e di lato il dito legge. Si comincia dopo 6 px, perché un tocco che
   trema resta un tocco. Al rilascio il browser manda il clic al bottone da cui
   il dito era partito, e la lettura tornava lì: dopo uno scorrimento il clic si
   scarta.
9. **Fuori**: il flusso grande di Analisi che, cambiando periodo, nel prototipo
   si scambia intero. `useRollingDigits` gira solo dopo un salvataggio, e la
   scheda (§4.6) non lo chiede: resta per un'altra volta.

### Il metodo, e un incidente

- Il nucleo (le tendine, le colonne, la fascia, il ciottolo) l'ha scritto
  l'orchestratore; gli scenari con le controprove un `esecutore`, la revisione un
  `revisore`, uno dopo l'altro.
- **Il worktree non va d'accordo con il perimetro dell'esecutore**: l'hook
  accetta solo file dentro la cartella del progetto della sessione, e un
  worktree fuori dal repo ne è fuori. Il lavoro è tornato nella cartella del
  repo, sul ramo.
- **Un push ha portato il primo commit del ramo su `master`**, e Vercel lo ha
  messo in produzione prima del collaudo. `master` non accetta il force push:
  un revert (`e087ce6`) l'ha tolto, e il ramo ha annullato il revert. Il primo
  tentativo di revert è fallito su un'opzione che `git revert` non ha (`-q`), e
  il comando dopo ha riscritto il commit sbagliato: visto prima di spingere.

### Come è stato collaudato

- **Unitari**: `lib/menu-origin.test.ts` (dove nasce una tendina: sotto, sopra,
  ai bordi) e `lib/columns.test.ts` (da quale colonna parte ognuna, quando il
  numero di colonne cambia).
- **`tests/e2e/tendine.spec.ts`**, sul conto in home e sulla valuta in
  Impostazioni: nasce dal comando (scala sotto 1 e origine scritta, a fine
  corsa niente); è coperta prima di finire di crescere (a un terzo la scala è
  ancora sotto 0,99 e gli strati già opachi); chiudendo la tendina vera sparisce,
  il fuoco torna al comando e la copia muta dura al più 130 ms; riaperta mentre
  esce, un pannello solo che riparte dalla copia; con il movimento ridotto solo
  opacità.
- **`tests/e2e/analisi-movimento.spec.ts`**: colonne ferme all'apertura; il
  report aperto subito è completo; cambiando periodo le colonne passano
  dall'altezza vecchia alla nuova; interrotte a metà ripartono da dove sono; la
  fascia segue il dito, col mouse e col tocco; il fondo del periodo scivola; con
  il movimento ridotto colonne, fascia e fondo passano di colpo.
- **Controprove**, ognuna con la build rifatta e lo scenario visto rosso per la
  ragione prevista: origine non scritta; strati coperti solo a fine corsa
  (`COVERED_AT = 1`); uscita di 400 ms; `takeOver` che non riprende niente
  (copie rimaste); movimento ridotto ignorato nelle tendine; Recharts di nuovo
  in `"auto"` (12 animazioni all'apertura); `settleColumn` tolto; la fascia
  senza viaggio; il ciottolo fermo; il movimento ridotto ignorato in colonne,
  fascia e ciottolo. L'interrotto a metà era rosso sul codice vero (la colonna
  0 ripartiva da 141 px invece dei 166 a schermo), ed è diventato verde con la
  correzione del punto 6.
- **Il secondo giro, dopo la revisione**: gli stessi scenari girano sulle otto
  tendine raggiungibili (il conto, la valuta, un filtro dei Movimenti, la
  campanella, i due profili, `Select` compatto, il calendario); la variante
  piena di `Select` non la usa nessuna pagina. In più: due filtri sotto lo
  stesso genitore non si scambiano la copia (rosso togliendo il confronto sul
  comando), e un dito rilasciato fuori dal grafico non fa scartare il clic da
  tastiera che viene dopo (rosso scartando sempre; col tocco, perché il mouse
  rilasciato fuori non manda il `pointerup` al grafico). Controprove anche per
  una tendina senza `anchor` (cade solo la sua) e per l'uscita senza copia.
  La suite intera: 175 verdi.
- **Senza controprova, detto negli spec**: il report completo (non ha mai un
  periodo precedente da cui animare, quindi nessuna mutazione lo fa cadere) e
  lo scarto del clic dopo uno scorrimento (togliendolo i due scenari restano
  verdi: in Chromium il clic del rilascio non arriva a un bottone che cambi la
  lettura). Il secondo va guardato sul telefono vero.
- **A mano**, con una sonda su Chromium: all'apertura zero animazioni; il
  cambio di periodo con le altezze intermedie e il ciottolo in viaggio; lo
  scorrimento del mouse che cambia la lettura subito mentre la fascia insegue;
  il conto che cresce da `scale(0.9)` con l'origine sul comando e la copia che
  esce con il fuoco già tornato.
