# #172 — le scorciatoie da tastiera

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva

La #172 chiedeva tre rifiniture. La riga nuova la segna la goccia d'inchiostro (#281), il saluto
per ora del giorno è nella home nuova (#242), ed Esc chiude i pannelli dalla #165. Restavano due
tasti: `N` per un movimento nuovo e `/` per cercare.

### Com'è fatto

- `lib/shortcuts.ts` dice quale tasto fa cosa. `useShortcuts()` lo ascolta, e vive con la barra
  laterale: dove lei non si vede (il telefono, il report, il wizard del PIN) non c'è nemmeno
  l'ascoltatore, o non fa niente.
- **«/» da un'altra pagina**: la richiesta resta in `useUIStore` (`searchAsked`) finché il campo non
  c'è, e scade. La navigazione è quella della voce della barra, che si accende subito.
- **I tasti si leggono sulla voce**, col puntatore sopra o col fuoco; allo screen reader li dice
  `aria-keyshortcuts`.

### Cosa è stato deciso, e perché

- **Mai con uno strato aperto**, e non solo sotto un pannello. Un pannello rende inerte la barra,
  una tendina no: `N` avrebbe aperto il movimento sopra un filtro aperto.
- **Mai sotto il velo del PIN**: il velo copre ma l'ascoltatore è sul documento, e allo sblocco si
  sarebbe trovato un pannello che nessuno aveva aperto.
- **La ricerca già scritta si seleziona**, così scrivere la sostituisce.
- **Limite noto**: le WCAG (2.1.4) chiedono di poter spegnere le scorciatoie di un tasto solo, per
  chi detta alla tastiera. Un'impostazione non c'è: se servirà, sta in Preferenze.

### Trovato dalla revisione

- Il riquadro del tasto copriva la fine di «Nuovo movimento»: accanto alla scritta restano 27 pixel.
  Ora prende il posto del «+», nella stessa casella.
- **Chi preme «/» e poi va altrove non vuole più la ricerca**: la richiesta restava accesa, e la
  visita dopo a Movimenti prendeva il fuoco da sola. Decade al cambio di pagina, e al clic
  su una voce o sul logo, che può non cambiarla.
- «/» aspetta `whenModalEntryGone()`: premuto subito dopo Esc, il passo indietro del pannello appena
  chiuso avrebbe scartato la navigazione.
- Chrome, compilando da solo un campo, manda un `keydown` senza tasto: `shortcutOf()` andava in
  errore, e l'errore sarebbe finito fra quelli dell'app ogni volta che succedeva dal computer.
- Due scenari guardavano «non si è aperto niente» nell'istante del tasto, o prima dell'idratazione:
  sarebbero stati verdi anche senza la difesa.

### Collaudo

`lib/shortcuts.test.ts` per i tasti, `tests/e2e/scorciatoie.spec.ts` per le difese e per il
telefono. Le controprove sono in testa al file.
