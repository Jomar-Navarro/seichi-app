# Fase 30b — la home sul modello approvato (#242)

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Cosa (2026-12-04)

La prima schermata della Fase 30 (#225) passata alla v2: la home, la barra in
basso e la barra laterale, sul canvas «Seichi · Home (Fase 30)», variante A2.
Le fonti: `docs/design/schede/home.md`, il canvas e `docs/design/zen-glass-v2.md`.
Nessuna migration.

- **Saldo e flusso in un vetro solo** (`HomeHero`), senza carosello: il saldo
  con i centesimi ridotti, il flusso col colore del segno e sotto le sue tre
  parti (D14). La spiegazione del saldo sta dietro un tocco sull'etichetta
  (D5). Da `lg:` saldo e flusso affiancati, divisi da una linea.
- **L'occhio** copre ogni importo della pagina, non solo il vetro:
  `amountsHidden` nello store e `HideableAmount` dove si scrive una cifra.
- **Messi da parte** (`HomeSaved`) e **Analisi** (`HomeTrend`, sei barre con i
  valori sopra) in pietra piatta; **Movimenti recenti** sul foglio unico di
  `List.tsx`, raggruppato per giorno.
- **Primi passi** in pietra, con i quattro segni in riga e il comando
  secondario.
- **Il saluto per ora del giorno** (#172), dall'orologio del browser.
- **Barra in basso**: Home, Movimenti, «+», Conti, Obiettivi (D11). **Barra
  laterale**: ensō, «Nuovo movimento», tutte le pagine, il profilo in fondo.
  Le voci in un posto solo, `components/UI/navItems.ts`.
- **Via** `FlowCard`, `AccountsBalanceCard`, `SummaryCard` e `Sparkline`, che
  nessun'altra schermata usava.

### Le parti del flusso aprono Movimenti su «Questo mese»

La scheda chiedeva che Entrate, Spese e Abbonamenti aprissero Movimenti già
filtrato sul tipo (**[cambia cosa fa]**). Ma Movimenti non aveva il mese: i
periodi erano 7 giorni, 30 giorni, 3 mesi e tutto. Aprire su «30 giorni»
avrebbe mostrato righe che non sommano il numero toccato, a ogni inizio mese.

Scelto con Jomar: **un periodo nuovo, «Questo mese»** (`mese` in
`TRANSACTION_PERIODS`). I confini sono quelli del secchio del mese di
`getDashboardTotals` (dal 1° al 1° del mese dopo, sull'orologio del server),
così la lista somma esattamente il numero della home. Movimenti legge `tipo` e
`periodo` dall'URL e li valida contro le liste note; un valore ignoto ricade
sul default. Anche l'export accetta `mese`.

Scartate: «30 giorni» (non somma), e un filtro di date libero (una forma
nuova per un solo ingresso).

### Il bottone secondario dentro una card è da 44

La v2 diceva il secondario «stessa altezza» del principale: 52 sul telefono.
Dentro la card dei Primi passi e nello stato vuoto della lista, 52 pesava più
del contenuto che accompagna. Scelto con Jomar: **`size="compact"`, 44**, il
bersaglio minimo, su telefono e computer. Scritto nella v2 §8.

### Scostamenti dal canvas, voluti

- **«Ho capito»** sta nella riga dei comandi del passo, come nel canvas, ma
  accanto resta «Importa un estratto conto» sul passo del primo movimento:
  è un'altra strada per la stessa voce, e il canvas non la toglieva per
  scelta.
- **Il sottotitolo di Analisi** dice «({simbolo})» invece di «in euro»: la
  valuta è quella del profilo (#171).
- **Le barre di Analisi** sono `rounded-full`, non a 6: i raggi sono tre.
- **Il numero sulla campanella** resta sull'inchiostro aka, non kin: kin sotto
  un testo da 12 non regge il contrasto.
- **Il padding del vetro** sul telefono è 20 (il `GlassCard` della v2), non
  i 22 del canvas: le spaziature sono multipli di 4.
- **«Nuovo movimento»** nella barra laterale è il `Button` della v2, con il
  testo da 16 del bottone, non il 14 del canvas: un pezzo, una forma.

### Il collaudo

Con `collauda-app`, su una build di produzione, prima su master e poi sul
branch, nei due temi a 414 e 1440, con dati e a vuoto:

- **L'aritmetica**: flusso 1.471,50 = 1.800,00 − 328,50 − 0,00; le righe di
  «Spese · Questo mese» in Movimenti fanno 18,50 + 220,00 + 90,00 = 328,50.
- **L'occhio**: chiuso, nessuna cifra resta nel testo della pagina.
- **Il saluto**: quattro fusi orari, tre risposte giuste.
- **Lo scheletro** si fotografa con JavaScript spento: gli script inline
  dello stream non scambiano il fallback, e la pagina resta sull'involucro.
- **La `LoadError`** non si è vista nel browser: le letture della home le fa il
  server, e farle fallire vuole la build col proxy guasto (`metodo.md`).

Un difetto trovato guardando: chiudendo l'occhio il vetro si accorciava di 6px.
I centesimi, 24px con interlinea 44, allineati alla linea di base nel `flex`
del saldo, scendevano sotto il box del numero grande; coperti, non c'erano
più. `leading-none` sui centesimi: 269 contro 269 a 414, 180 contro 180 a 1440.
