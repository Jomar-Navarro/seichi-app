---
paths:
  - "lib/icon-*.ts"
  - "lib/seichi-icons.tsx"
  - "lib/i18n/dictionaries/icons.ts"
  - "components/UI/CategoryIcon.tsx"
  - "components/features/IconPicker.tsx"
---

# Icone di categorie e obiettivi

Storia: `docs/storia/issue-147-icone-libreria`.

1. **Un id non si toglie e non si rinomina mai**: sta in `categories.icon`. Uno
   che non si vuole più proporre passa in `RETIRED_ICONS`, col suo disegno.
   Perché: tolto, le categorie che ce l'hanno diventano un punto.
2. **L'id è nostro, non il nome dell'export di Lucide**: se Lucide rinomina, in
   `icon-map.ts` cambia l'import. Perché: `Bike` è già solo un alias.
3. **`icon-library.ts` contiene solo stringhe**: lo importano le server action,
   che rifiutano un id sconosciuto con `isIconId()`.
4. **Un'icona si disegna con `CategoryIcon`** (o `resolveIcon()`), mai cercando
   nella mappa a mano. Perché: erano nove ricerche con ripieghi diversi.
5. **Nomi e parole chiave stanno in `dictionaries/icons.ts`, non in `t`**, e li
   importa solo il selettore. Perché: `t` viaggia nell'HTML di ogni pagina. Il
   nome dice il disegno («Edificio con colonne»), non il significato.
6. **Un'icona nuova si sceglie guardandola nella griglia**: due quasi uguali
   sono rumore.
