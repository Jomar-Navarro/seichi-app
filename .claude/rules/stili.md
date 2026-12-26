---
paths:
  - "**/*.tsx"
  - "app/globals.css"
---

# Stili: Zen Glass, temi, Tailwind

Storia: `docs/storia/zen-glass-origine`, `fase-30a-fondamenta` fino a `fase-30i-investimenti`, `fase-18-tema`, `issue-081-firefox-bordi`,
`issue-126-contrasto`, `fase-27-mobile`,
`fase-28-responsive`, `fase-28e-desktop`, `issue-261-computer`.

L'estetica è il minimalismo giapponese: vetro satinato, pietra, carta di riso.
Ombre soffuse, mai nere; mai effetti cyber o plastica. La direzione è
`docs/design/zen-glass-v2.md` (Fase 30): le regole qui sotto ne sono la parte
che vive nel codice.

## Token

`app/globals.css` è la fonte: `:root` è il chiaro, `.dark` lo scuro. Qui sotto i
valori chiari.

```css
--color-tsuki #f5f1e8  --color-kami #ece6da   /* carta, superfici */
--color-yoru  #33373d  --color-kage #4a4e45   /* testo primario, secondario */
--color-midori #6f8a63 /* entrate */   --color-aka #b47358      /* uscite */
--color-ao     #6e86a8 /* investimenti */ --color-kin #ae8b49   /* risparmi */
--color-murasaki #8a6fc4 /* ricorrenti, abbonamenti */
--ink-midori #5c7350 --ink-aka #96543d --ink-ao #4c6588 --ink-kin #7f6229
--ink-murasaki #6b4fa8 --ink-kiri #6b6558      /* gli stessi, come TESTO */
--on-accent #ffffff  /* in .dark: #1b1a18 */
```

Il tema scuro è *sumi* (D2): fondo `#1b1a18`, testo `#ece6da`, secondario
`#a59d8e`, accenti `#93ad85 #d0907a #8fa7c9 #cba86a #a891d9`, tutti sopra 4,5:1
sulle superfici scure. Lo stesso colore vive anche fuori dal CSS (lo `style` di
`<html>`, il manifest, gli splash): si cambiano insieme.

1. **Accento ≠ inchiostro.**
   - Gli accenti servono a riempimenti, pastiglie, icone e grafici, dove basta
     un contrasto di 3:1.
   - Il testo colorato usa l'inchiostro: `text-aka-ink`, `TIPO_INK` accanto a
     `TIPO_COLOR`; un budget dà un tono solo (`budgetTone()`), da cui la barra
     prende l'accento e la cifra l'inchiostro.
   - In scuro gli inchiostri coincidono con gli accenti, tranne `--ink-kiri`.
2. **Sopra un riempimento d'accento va `--on-accent`, mai `#fff`**: gli accenti
   invertono la luminosità fra i due temi.
3. **Usa le classi Tailwind, non `var()` inline.** Il nome del token e quello
   della classe non coincidono, e una variabile inesistente non fa rumore.

   | serve | token | classe |
   |---|---|---|
   | bordo | `--border` | `border-subtle` |
   | testo primario | `--text-primary` | `text-foreground` |

   `--color-border` e `--color-primary` NON esistono.
4. **Il testo si colora con `text-foreground` e `text-muted`**, mai con i neutri
   del marchio (`tsuki`, `kiri`, `yoru`), che non cambiano in `.dark`.
   `--text-disabled` risolve allo stesso colore di `--text-muted`: la gerarchia
   fra i due è tipografica.
5. **Il tema lo decidono due cookie** (la scelta e il valore risolto), letti dal
   root layout, così il primo byte è già giusto. Niente `localStorage`, niente
   `suppressHydrationWarning`.

## La v2: scala, superfici, pezzi

1. **Il testo ha sei misure**, classi che portano interlinea e peso:
   `text-hero` 40, `text-title` 28, `text-section` 18, `text-body` 16,
   `text-note` 14, `text-caption` 12; più `text-amount` e
   `text-amount-summary` (e i loro `-symbol`, `-cents`) solo nel pannello,
   `text-hero-cents` i centesimi del saldo in home. Niente
   `text-[13px]`, niente mezzi pixel, niente sotto i 12. Perché: 30 misure
   scritte a mano erano la prima causa dell'effetto «generato».
   - Le misure di Tailwind (xs, sm, base…) restano solo nelle schermate non
     ancora passate alla v2.
2. **Tre raggi**, più quello del vetro: `rounded-card` 24, `rounded-inner` 12,
   `rounded-full`; `rounded-glass` 28 solo sul vetro.
3. **Spaziature in multipli di 4** (4, 8, 12, 16, 24, 32, 48): in Tailwind 1, 2,
   3, 4, 6, 8, 12. Fra due sezioni 32, fra titolo e contenuto 12.
4. **Tre livelli di superficie** (D12), con le utility che portano fondo,
   anello e ombra insieme:
   - `surface-glass`: la cosa più importante della schermata, una sola;
   - `surface-stone`: i gruppi, solo l'anello;
   - nessuna superficie per titoli e intestazioni.

   Per ciò che galleggia `surface-float`, o `surface-float-solid` sopra un
   pannello, e `surface-sheet`; per una scelta fatta
   `surface-selected`; per un campo `field-ring`. Vetro e pietra non sono
   colori: niente `bg-` per loro, o si compone un materiale a metà.
5. **Un pezzo per tipo, in `components/UI/`**: `Button` (principale e
   secondario), `TextAction`, `SectionTitle`, `PageHeader`, `GlassCard` e
   `StoneGroup` (`Surface.tsx`), `ListSheet`, `ListDay`, `ListRows` e `ListRow`
   (`List.tsx`), `ShareRow` (una parte di un totale, D23), `CategoryIcon`, `EmptyGroup`,
   `CommandRow`, `Chip` e `ChipRow`, `SegmentedControl`, `Field`, `TextArea`, `SelectField`, `Checkbox` e
   `CheckMark`, `ProgressBar`, `ChoiceMenu`, `ExplainLabel` e `HeroAmount`
   (`HeroFigure.tsx`). Una schermata li compone e non ne
   inventa; una seconda forma si giustifica nella v2.
   - `components/UI/legacy/` tiene i pezzi di prima finché le loro schermate non
     passano alla v2.
   - `/pezzi` li mostra nei due temi affiancati, solo in `next dev`.
   - Il secondario dentro una card è `size="compact"`, 44 (v2 §8).
   - Ogni cifra della home passa da `HideableAmount`, o l'occhio la lascia
     scoperta (`fase-30b-home`).
6. **I comandi non sono colorati**: l'inchiostro principale, riconoscibili dalla
   forma. Il colore dice un tipo o uno stato; il rosso solo per ciò che perde
   dati e non si annulla (`CommandRow tone="danger"`; pieno, `Button
   variant="danger"`, solo nella conferma di un'eliminazione).
7. **Un comando con conferma è una `CommandRow`** con icona e frase, mai
   testo nudo, che non sembra toccabile (`fase-30e-conti`). I due comandi della
   conferma stanno in `ConfirmActions`: appena comparsi non prendono tocchi
   (`useArmed()`), perché un doppio tocco eliminava un viaggio.

## Bordi, ombre, livelli

1. ⚠️ **Mai un `border` traslucido su un elemento arrotondato**: Firefox lascia un
   quadrato agli angoli.
   - Usa `ring-border` o `card-shadow-ring`, `box-shadow-ring`,
     `modal-shadow-ring`.
   - Uno stato (fuoco, errore, selezionato) riscrive l'anello intero con
     `box-shadow`, oppure usa un bordo OPACO. Un `borderColor` su un elemento
     senza `border` non colora niente.
   - Il tratteggio, che `box-shadow` non sa fare, è un SVG (`DashedBorder`).
2. **Il vetro sfocato su un elemento arrotondato si fa in tre livelli**: il
   guscio (`overflow-hidden`, anello, ombra), il vetro (`absolute inset-0`,
   `backdrop-blur`, senza raggio proprio), il contenuto.
   - Una tendina si fa con `MenuSurface`, che porta anello e ombra su uno
     strato suo, per poter sfumare (`movimento.md` 25).
3. **`overflow-x-auto` ritaglia anche in verticale**: ombre e tendine `absolute`.
   - Una riga di chip scorre (`ChipRow`), con tendine `fixed` (`ChoiceMenu`).
   - Dentro un `@container` una tendina `fixed` esce con `InSheetLayer`. Perché: dove il
     contenitore ha il contenimento di layout, si posa su di lui e non sulla finestra (#365).
   - In un carosello il padding va sulle pagine, non sul contenitore.
   - Una testata `sticky` dentro `BottomSheetShell` si incolla con `-top-2
     lg:-top-6`, non `top-0`, che conta dal bordo interno del padding. Perché:
     ciò che scorre ricompariva sopra di lei (`issue-147-icone-libreria`).
4. **`backdrop-filter` crea un contesto di impilamento**: nessuno z-index scritto
   dentro una card di vetro ne esce, e il livello lo alza il chiamante.
5. **La scala degli z-index**: `BottomNav` 40, una card con la tendina aperta 60,
   il velo del PIN 65, `BootSplash` 70. Un livello nuovo sopra 60 va confrontato
   col velo, o i dati restano visibili sopra il blocco.

## Tailwind

1. **Ogni classe sta scritta per intero nel sorgente**: lo scanner legge il
   testo, non esegue il codice.
   - Niente `grid-cols-${n}`: si usa uno `style` inline o un ternario fra classi
     complete.
   - Mai una classe incollata a `${` in un template: lascia uno spazio prima.
2. **Non nominare in un commento del codice una classe che non deve esistere**:
   i commenti sono scansionati e la rigenerano. I `.md`, `.claude`, `scripts`,
   `supabase` e i test sono esclusi (`@source not` in `globals.css`).
3. **Queste classi non esistono**: `text-md`, `text-primary`, `bg-glass-border`,
   `bg-stone` e `bg-glass` (si usano le utility `surface-*`).
4. **`npm run audit:tokens` fa quattro controlli**:
   - A: `var()` non definite (quelle di next/font si leggono da `app/layout.tsx`);
   - B: classi non generate, misurate su una build di produzione;
   - C: inchiostri non mappati in `@theme inline`;
   - D: classi incollate a `${`.

   Non vede un nome di token usato come valore CSS (`background: ao`).
5. **Una controprova sul CSS si fa su una build di produzione**, mai sul dev
   server: in sviluppo Tailwind accumula le classi già generate.

Il movimento (transizioni, animazioni, risposta al tocco) sta in
`.claude/rules/movimento.md`.

## Telefono, tablet, desktop

1. **Sul telefono**:
   - altezze in `dvh` o `svh`, mai `vh`;
   - `env(safe-area-inset-*)` su nav, FAB, header e modali;
   - input a 16px o più, o iOS zooma al fuoco;
   - bersagli di tocco di almeno 44×44px.
2. **Breakpoint**:
   - sotto `lg:` (1024px) è l'app del telefono, iPad in verticale compreso;
   - da `lg:` la sidebar e i dialog centrati;
   - gli split di pagina a due colonne da `xl:`, Impostazioni da `lg:`;
   - da `xl:` una pagina con poco contenuto sta accanto all'elenco da cui si
     sceglie (D21): Impostazioni, Conti e Obiettivi, ognuna con il suo
     layout, la pagina che toglie da `xl:` padding e tetto
     (`SETTINGS_SUBPAGE`, `SPLIT_PAGE` in `split-view.ts`). La lista si monta
     solo dove la barra laterale si vede, e un pannello che sotto 1280
     resterebbe nascosto ma leggerebbe dati sta in `WideOnly`. Perché: da sola era una colonna da telefono nel vuoto
     (#261);
   - niente `md:`.
3. **Il contenitore delle pagine da `lg:`**: `lg:px-10 lg:pt-9 lg:pb-12
   lg:max-w-360 lg:mx-auto lg:w-full`: cresce fino a 1440 con i margini, poi
   l'app si ingrandisce (D22, `.app-scale`). Perché: a 1152 da 1920 in su la
   pagina era una colonna in mezzo al vuoto (#261).
   - Un pezzo che sta in una delle due colonne si divide sulla **sua** larghezza
     (`@container`, `lg:@min-[640px]:`), non su `lg:`. Perché: a 1280 la colonna
     è più stretta che a 1024, e gli importi andavano a capo (`fase-30j-analisi`).
4. **Un pezzo montato due volte, uno per breakpoint**, ha la copia nascosta in
   `display: none`, quindi fuori dal Tab e dall'albero di accessibilità.
5. **L'hover si attiva solo con un puntatore che non preme**: `onPointerEnter`
   con `e.pressure === 0`. Un tap emette anche gli eventi del mouse.

## Stampa

`/analisi/report` è un documento.

- `.paper` riporta i token chiari condividendo il selettore con `:root`, e
  dichiara `color` a parte.
- Il fondo è `--color-tsuki`, mai vetro.
- In stampa si usano gli inchiostri, perché gli sfondi non si stampano.
- `print:border` dove un anello deve restare visibile sulla carta.
