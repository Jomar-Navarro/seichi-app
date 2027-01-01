---
paths:
  - "lib/pending-deletion.ts"
  - "components/features/UndoBar.tsx"
  - "components/features/useDeleteWithUndo.ts"
  - "components/UI/ConfirmActions.tsx"
  - "components/UI/ConfirmDialog.tsx"
  - "components/UI/DangerButton.tsx"
  - "app/api/elimina/**"
---

# Eliminare: «Annulla» o conferma

Storia: `docs/storia/issue-164-annulla-eliminazione.md`.

1. **Una riga sola che non si porta via altro si elimina con `useDeleteWithUndo()`**, senza
   conferma: movimento, regola ricorrente, categoria, ricevuta. Perché: la conferma a ogni
   gesto si tocca senza leggerla, e non serve a chi si accorge dopo.
2. ⚠️ **Obiettivo, conto, viaggio, import e account tengono la conferma esplicita**, che dice
   che cosa se ne va. Perché: cinque secondi non bastano a capire che cosa è sparito.
3. **Ogni lista che mostra quelle righe passa da `useVisibleRows()`**, prima di decidere se è
   vuota e prima di `useInkDrop`. Perché: la riga sparirebbe da una lista e non dalla gemella.
4. **Un rifiuto che il server sa già si chiede prima** (`checkCategoryDeletion`), e l'action
   ricontrolla. Perché: si leggerebbe «eliminata», e cinque secondi dopo che non si poteva.
5. ⚠️ **Lasciare la pagina conferma**: cambiando indirizzo, in secondo piano, uscendo o
   cambiando account (`deletions.settle()`, prima che la sessione cambi). Perché: la riga che
   si è vista sparire tornerebbe alla riapertura.
6. **`/api/elimina` è l'unica route che scrive dati**, e chiama le stesse action: solo una
   `fetch` con `keepalive` sopravvive alla pagina. Un tipo nuovo va aggiunto lì e nell'hook.
7. **Lo scudo del doppio tocco resta**: la riga sotto sale al posto di quella sparita, e il
   secondo tocco eliminerebbe anche lei.
