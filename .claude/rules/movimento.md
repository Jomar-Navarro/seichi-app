---
paths:
  - "**/*.tsx"
  - "app/globals.css"
  - "lib/spring.ts"
  - "lib/motion.ts"
  - "lib/sheet-gesture.ts"
  - "components/UI/sheet-motion.ts"
  - "components/UI/useSheetMotion.ts"
  - "components/UI/*-motion.ts"
  - "components/UI/useRollingDigits.ts"
  - "components/UI/useInkDrop.ts"
  - "lib/digits.ts"
  - "lib/flip.ts"
  - "lib/ink-drop.ts"
  - "lib/journey.ts"
  - "lib/last-navigation.ts"
---

# Movimento

Storia: `docs/storia/issue-153-movimento-ridotto`, `fase-29a-risposta-al-tocco`,
`fase-29b-il-foglio`, `fase-29c-il-movimento-nuovo`,
`fase-29d-dalla-riga-al-dettaglio`.
Il progetto è `docs/design/schede/movimento.md`, con le misure e i momenti; D27 e
D28 nella v2.

1. **Ogni animazione dichiara accanto alla sua definizione cosa fa con
   `prefers-reduced-motion`.**
   - Si ferma con `animation: none` più l'opacità di un fotogramma che
     l'animazione mostra davvero.
   - Oppure resta, con la ragione scritta lì.
   - Niente regola globale che azzera le durate.
2. **Lo splash (`zg-boot-out`) resta anche con il movimento ridotto**: è una
   dissolvenza, e con `animation: none` coprirebbe l'app per sempre.
3. **In Recharts `isAnimationActive` resta su `"auto"`**, che legge da sé il
   movimento ridotto; `false` solo per la stampa.
4. **Gli scorrimenti chiesti da JavaScript passano da `scrollBehavior()`**
   (`lib/motion.ts`). Le transizioni che spostano molto hanno
   `motion-reduce:transition-none`.
5. **Sotto il dito**: `press` per i bottoni pieni e i chip, `press-small` per il
   «+» e le sole icone, `active:bg-selected` per le righe di una lista,
   `active:opacity-70` per il resto. Nessun'altra opacità. Perché: erano tre, e
   l'80 su un bottone scuro non si vedeva (#279).
6. **Mai una curva che parte piano** (`ease-in`), nemmeno uscendo. Un
   `transition-*` senza durata vale già 120 ms con la curva giusta.
7. **Si muove con `transform`, `translate`, `scale` e `opacity`**, mai con
   larghezze o margini; da JavaScript con `element.animate()`, senza `fill`, e
   chiedendo `prefersReducedMotion()`. Mai un ciclo `requestAnimationFrame`.
   Perché: si ferma mentre React monta la pagina, cioè proprio durante il gesto.
   Ciò che si può interrompere usa la molla (`lib/spring.ts`).

## I pannelli (#280)

8. **Un pannello passa da `BottomSheetShell` o da `ConfirmDialog`**, che lo
   scrivono nello strato dei pannelli (`InSheetLayer`) e lo muovono con
   `useSheetMotion`: salita, trascinamento, dissolvenza, e la copia che esce
   dopo lo smontaggio. Perché: dietro un foglio il contenuto arretra con un
   `transform`, che porterebbe con sé un pannello `fixed` scritto dentro di lui.
9. **Arretra solo ciò che porta `data-recede`** (il contenuto e la barra in
   basso, ognuno per sé), mai un loro antenato comune: sposterebbe i `fixed`.
   Un elemento arretrato si misura senza il suo `transform`
   (`untransformedTop`), o a ogni ridimensionamento origine e ritaglio
   scivolano.
10. ⚠️ **Mai un'opacità sotto 1 su un antenato di un `backdrop-filter`**: ne
    diventa la radice, e il vetro non sfoca più niente fino all'ultimo
    fotogramma. Sfumano gli strati, segnati `data-sheet-fade`: il vetro, il
    contenuto, e l'ombra su uno strato suo accanto al guscio. L'opacità del
    vetro stesso va bene.
11. **Un'animazione si legge prima di fermarla**: chi le subentra (la copia, il
    pannello riaperto) parte da dove era arrivata, con posizione, velocità o
    opacità, e solo da una dello stesso tipo. Perché: chiuso a metà ingresso,
    la copia ripartiva opaca.
12. **Un'area da trascinare ha `touch-none` e `select-none`**, e un
    `pointercancel` non è un rilascio: non chiude mai. Perché: un trascinamento
    selezionava il titolo e il successivo, in WebKit, perdeva il puntatore; e un
    gesto del sistema chiudeva il foglio con ciò che c'era scritto.
13. **La copia che esce è muta**: senza `id`, ruoli e rimandi `aria-*`, `inert`
    e `aria-hidden`. Si prende in `useLayoutEffect` e compare solo se il
    pannello vero è davvero smontato (in sviluppo React lo rimonta).

## Il movimento nuovo (#281)

14. **Un numero che cambia per un gesto passa da `useRollingDigits`**, con
    `scope` se può mostrare un altro conto o un altro periodo. Gira una copia
    muta posata sopra; il numero vero resta nel DOM a opacità 0, letto dallo
    screen reader. Perché: un testo spezzato in colonne si leggerebbe a pezzi.
15. **Un segnale che parte da un salvataggio aspetta la chiusura del pannello**:
    il «prima» (posizioni, cifre) si congela finché `isTransactionModalOpen`.
    Perché: la risposta dell'action porta già la pagina rivalidata, e il numero
    cambiava dietro il foglio prima di diventare un gesto.
16. **Una lista che riceve la goccia** (`useInkDrop`) passa righe con
    un'identità stabile (`useMemo`) e `rowKey` su ogni riga. Perché: la goccia
    cade quando l'array cambia dopo il salvataggio, e uno ricostruito a ogni
    render la fa cadere sui dati vecchi. La goccia è l'inchiostro del tipo, diluito,
    mai `bg-selected`: il grigio della riga toccata si leggeva come
    un'evidenziazione (#290). Il colore lo legge dall'elemento che `ListRow`
    segna `data-ink-source` (l'icona, o l'importo dove manca), mai da una
    posizione: senza icona il primo figlio era il titolo.
17. **Un bottone che salva e chiude è `SaveButton`**: le liste si aggiornano
    (`onWrite`) e l'annuncio parte PRIMA della spunta. Perché: chiudendo
    durante la spunta le liste restavano vecchie (#122).
18. **Una copia che si anima nasce da `copyOf`** (`sheet-motion.ts`): muta come
    quelle dei pannelli. Ciò che si cerca nel pannello salta le copie
    (`[data-step-exit]`). Perché: una copia nascosta ha un box, e il volo
    dell'importo girava su di lei.
19. **Un'entrata finisce al primo gesto** (`settleOnGesture` in
    `step-motion.ts`): un tocco o un tasto la porta a termine. Perché: un
    elemento che sfuma è un contesto di impilamento, e una tendina `fixed`
    aperta dentro di lui finiva sotto i campi che seguono.

## Dalla riga al dettaglio (#282)

20. **Un elemento che passa da una pagina all'altra viaggia con
    `journey-motion.ts`, non con `<ViewTransition>`.** Perché: quello non anima
    Indietro, non si interrompe e aspetta la pagina d'arrivo; il criterio vuole
    il viaggio al tocco, Indietro compreso.
21. **Una pagina che si apre da una riga ha uno scheletro che sa già ciò che la
    riga mostrava** (`loading.tsx` dentro `[id]`, mai nel segmento padre, che
    coprirebbe anche la lista). L'anteprima vale solo per l'id dell'URL, e la
    consuma la pagina vera all'arrivo.
22. **Una meta si cerca solo fra gli elementi visibili** (`shown()`): Next può
    tenere montata la pagina lasciata in `display: none`, e una meta nascosta
    misura zero.
23. **L'inizio di una navigazione si ascolta con `onNavigationStart`**
    (`lib/last-navigation.ts`), Indietro del sistema con l'evento `navigate` di
    tipo `traverse`. Perché: Next scrive l'URL di una push solo a pagina pronta,
    e al `popstate` il dettaglio è già tolto.
24. **Un originale nascosto mentre la sua copia si anima porta un attributo**
    (`data-journey-hidden`), non un'opacità inline. Perché: la usano anche le
    cifre che girano, e finendo la toglievano sotto la copia in volo.
