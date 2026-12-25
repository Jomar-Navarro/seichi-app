# Scheda — Pianifica: come dividere le entrate del mese

> Il progetto è la issue #146 (le decisioni del 2026-11-03 restano). Questa scheda la
> porta nella v2 (`docs/design/zen-glass-v2.md`): materiali, pezzi, parole. Dove la
> issue e la v2 non coincidono, vince la v2, e la sezione 9 dice cosa cambia e perché.
> Le tavole sono sul canvas «Seichi · Pianifica».

## 1. Che cos'è

Arriva un'entrata, e prima di spenderla si prova a dividerla: si scrivono le entrate
attese e le voci in cui finiranno (l'affitto, la spesa, ciò che va da parte), e accanto
si vede quanto resterebbe. È il foglio «Budget mensile» usato finora, dentro Seichi.

- **È una prova**: non cambia i movimenti né i budget. La pagina lo dice sotto il titolo.
- **Un piano per mese**, copiabile dal mese prima.
- **Solo iPad e computer** (da 1024): è una tabella da compilare.

## 2. Dove vive

- **`/pianifica`**, nella barra laterale (#295) fra le pagine che si guardano ogni
  tanto: Investimenti, Analisi, **Pianifica**, Viaggi. Analisi guarda il mese
  passato, Pianifica quello che viene: stanno accanto. La barra in basso non la
  riceve.
- **Sotto 1024** la pagina non ha la tabella, ma la schermata della tavola 7: una
  frase e «Torna alla home». Lo decide il CSS, così il primo byte è già giusto. La
  frase non dice «è pensata per iPad»: sotto 1024 c'è anche l'iPad in verticale, e
  leggerla con l'iPad in mano sembrerebbe un errore.
- **Con `SIDEBAR_COOKIE` a «0»** il server non legge il piano: nessuna lettura per una
  tabella che nessuno vede. Il cookie assente vale «1».

## 3. La pagina, dall'alto

**L'intestazione** (`PageHeader`): «Pianifica» e, come comando di destra, il mese con
le due frecce («‹ novembre 2026 ›»). Sotto il titolo, in didascalia: «È una prova: non
cambia i movimenti né i budget.»

**Il risultato**, l'unico vetro della pagina (`GlassCard`, D12):

- «Ti resterebbero» e la cifra protagonista (`HeroAmount`), **neutra**: è ciò che resta
  da assegnare, non un saldo. Sotto, «28% delle entrate».
- Le parti, righe con la barra (`ShareRow`, D23): una per tipo presente fra le voci,
  nel colore del tipo e con importo e percentuale delle entrate. Spese (aka),
  Abbonamenti (murasaki), Risparmi (kin), Investimenti (ao). Un tipo senza voci non ha
  la sua riga.
- **Più voci che entrate**: la cifra diventa «Superi le entrate di» con l'importo
  nell'inchiostro aka, e le parti si dicono sul totale delle voci, non sulle entrate.
  Sotto la cifra lo dice una frase intera: «Qui sotto, le parti sono sul totale delle
  voci, non sulle entrate.» Niente «le voci sono il {pct}% delle entrate»: l'articolo
  non si accorda con ogni cifra (i18n.md 5).
- **Nessuna entrata**: niente cifra né percentuali, e al loro posto «Aggiungi
  un'entrata per vedere come dividerla.» Le parti restano col solo importo: senza
  barra né percentuale, che avrebbero bisogno di una base.
- «Usa come budget» (PR B), un secondario sotto le parti; fra 1024 e 1279, sotto la
  cifra.

**La tabella**, due gruppi di pietra (`StoneGroup`) con il loro titolo (`SectionTitle`):

- **Entrate**: una riga per entrata (nome e importo) e «Aggiungi un'entrata».
- **Come le dividi**: una riga per voce, con nome, tipo, importo e parte delle entrate,
  e «Aggiungi una voce».
- Sopra le colonne, in didascalia: «Entrata» e «Previste» nel primo gruppo, «Voce»,
  «Tipo», «Previste» e «Parte» nel secondo. È una tabella vera (`<table>`, `th
  scope`), e il cestino ha la sua intestazione nascosta. La colonna «Effettive» arriva
  con la PR C, a destra di «Previste».
- In fondo a ogni gruppo il totale («In tutto»), neutro.
- **Una riga collegata** a una categoria ha la sua icona (`CategoryIcon`, nel colore
  del tipo) e il suo nome attuale. **Una riga libera** ha il nome scritto a mano e il
  tipo scelto da un menu (`ChoiceMenu`: Spesa, Abbonamento, Risparmio, Investimento),
  partendo da Spesa.
- **Una voce collegata a una spesa con un limite** lo dice sotto il nome: «Limite
  attuale 250,00 €». Arriva con la PR B, insieme a «Usa come budget» che lo cambierebbe.
- **Aggiungere** apre la scelta fra le categorie del tipo giusto, con «Scrivi un nome»
  in fondo per una riga libera. Una categoria già nel piano non si propone due volte
  (lo vieta anche il database). Per le voci le categorie stanno in quattro gruppi, uno
  per tipo, con il nome del tipo sopra (tavola 5).
- **L'importo si scrive nella riga**, come il limite globale (`GlobalBudgetSection`):
  campo a 16, allineato a destra, `inputMode` della valuta. Si salva lasciando il
  campo, e Tab passa al campo dopo. Se il salvataggio non riesce, l'errore sta sotto
  il nome della voce («Non salvato: è tornato l'importo di prima. Riprova.») e il campo
  torna al valore salvato: mai una cella che mostra ciò che non c'è.
- **Eliminare** una riga: due tocchi, come per le ricevute (`AttachmentPicker`). Il
  primo trasforma il cestino in «Conferma», pastiglia piena d'aka con `--on-accent`; il
  secondo, passato `ARM_MS`, toglie.
- **Righe da 56**, bersagli da 44: l'iPad si usa col dito.

**Un mese senza piano**: al posto della tabella il titolo «Novembre non ha ancora un
piano», una riga sotto («Scrivi le entrate che aspetti e come vuoi dividerle, oppure
parti da ciò che Seichi sa già.») e un gruppo di pietra con tre comandi (`CommandRow`):
«Inizia da zero», «Copia il piano di ottobre» (solo se c'è; sotto, «2 entrate e 7
voci, con gli importi di ottobre», con `plural()`), «Compila da ricorrenti e budget»
(PR B; sotto, «Le ricorrenti di novembre e i budget mensili. Non toglie niente.»). Il
risultato non c'è ancora: niente vetro vuoto.

**Una lettura fallita** è `LoadError` con «Riprova», mai il mese senza piano: inviterebbe
a rifare un piano che esiste (#124).

## 4. Le larghezze

- **Da 1280** (`xl:`), due colonne: la tabella a sinistra, larga, e il risultato a
  destra, che resta in vista mentre la tabella scorre (`sticky`).
- **Fra 1024 e 1279** una colonna di 688: il risultato in cima, con la cifra a sinistra
  e le parti a destra, divise sulla sua larghezza (`@container`, stili.md), poi la
  tabella. Il risultato qui non è `sticky`: alto 200, su un portatile coprirebbe un
  terzo della tabella.
- Il contenitore è quello delle pagine da `lg:` (`lg:max-w-360`, D22).

## 5. I numeri

- In centesimi interi, formattati solo alla fine (`formatMoney`): niente «€ -0,00».
- **Ti resterebbero** = totale delle entrate − totale delle voci. Il piano non usa le
  parole dei numeri dell'app per i suoi totali: «In tutto», non «Uscite» né «Flusso».
- Le percentuali sono sul totale delle entrate, e quelle della card (le parti più
  «Ti resterebbero») sommano a 100: resto maggiore, o tre «33%» sembrano un errore.
- Con più voci che entrate le parti si dicono sul totale delle voci, e sommano a 100
  da sole.
- Una riga a zero è ammessa («Regali 0 €» è un promemoria): conta zero, ha «0%».

## 6. Le parole

| dove | it | en |
|---|---|---|
| titolo | Pianifica | Plan |
| sotto il titolo | È una prova: non cambia i movimenti né i budget. | It's a rehearsal: it doesn't change your transactions or budgets. |
| la cifra | Ti resterebbero | You'd have left |
| sotto la cifra | {pct} delle entrate | {pct} of your income |
| oltre | Superi le entrate di | You're over your income by |
| sotto la cifra, oltre | Qui sotto, le parti sono sul totale delle voci, non sulle entrate. | Below, the shares are of your items' total, not of your income. |
| nessuna entrata | Aggiungi un'entrata per vedere come dividerla. | Add your income to see how to split it. |
| i due gruppi | Entrate · Come le dividi | Income · How you split it |
| le colonne | Entrata · Voce · Tipo · Previste · Parte | Income · Item · Type · Planned · Share |
| il totale | In tutto | Total |
| aggiungere | Aggiungi un'entrata · Aggiungi una voce · Scrivi un nome | Add income · Add an item · Type a name |
| il limite | Limite attuale {amount} | Current limit {amount} |
| non salvato | Non salvato: è tornato l'importo di prima. Riprova. | Not saved: the previous amount is back. Try again. |
| eliminare | Elimina {nome} · Conferma | Delete {name} · Confirm |
| mese senza piano | {Mese} non ha ancora un piano · Scrivi le entrate che aspetti e come vuoi dividerle, oppure parti da ciò che Seichi sa già. | {Month} doesn't have a plan yet · Write the income you expect and how you want to split it, or start from what Seichi already knows. |
| i tre comandi | Inizia da zero · Copia il piano di {mese} · Compila da ricorrenti e budget | Start from scratch · Copy {month}'s plan · Fill from recurring and budgets |
| sotto i comandi | {entrate} e {voci}, con gli importi di {mese} · Le ricorrenti di {mese} e i budget mensili. Non toglie niente. | {income} and {items}, with {month}'s amounts · {Month}'s recurring and the monthly budgets. Nothing is removed. |
| sotto 1024 | Per Pianifica serve uno schermo largo: un computer, o un iPad in orizzontale. · Torna alla home | Plan needs a wide screen: a computer, or an iPad in landscape. · Back to home |

Mai: **Disponibile** (è un altro numero, 24a), **Risparmiati** per ciò che resta
(risparmio è un tipo), **Saldo** (è giacenza), **Uscite** per il secondo gruppo (ci
stanno anche risparmi e investimenti, che uscite non sono), «spese totali».
«Stipendio» lo scrive l'utente: l'app non sa quale entrata lo sia.

## 7. Lo schema c'è già

Le tabelle sono nate con i viaggi (`20261126_budget_plans.sql`, #312), pensate anche
per il mese:

- `budget_plans.month` (il primo del mese, uno per utente e mese) oppure `trip_id`;
- `budget_plan_rows.side`: `soldi` per le entrate (`type` nullo o `entrata`), `voci`
  per il resto (`spesa`, `abbonamento`, `risparmio`, `investimento`); `label` sempre
  scritto (la fotografia, se la categoria sparisce); `amount >= 0`; `position`;
  `per_day` solo per i viaggi;
- una riga per categoria e piano; la categoria con la chiave composita `(id, user_id)`:
  il debito della #123 qui non c'è;
- `delete_current_user()` le comprende già.

Quindi **nessuna migration**, da confermare nel piano del codice: chi scrive le righe
di un mese (le action sotto RLS, o una funzione come `save_trip_plan_row()`) lo decide
il piano della PR A.

Una frase da riscrivere con la PR A: il README dell'export descrive
`budget_plan_rows` solo per il viaggio («side «soldi» è quanto si vuole spendere,
«voci» è il limite di una categoria», `it.ts` ed `en.ts`). Con il mese, «soldi» sono
anche le entrate previste e «voci» il modo di dividerle.

## 8. Le tavole del canvas

1. 1440 chiaro: un piano pieno, due colonne.
2. 1440 sumi: lo stesso.
3. 1024 chiaro: una colonna, il risultato in cima.
4. 1024 sumi.
5. Il risultato in tre stati («Ti resterebbero», «Superi le entrate di», nessuna
   entrata); due righe (un importo non salvato, il primo tocco sul cestino); il menu
   del tipo di una riga libera; la scelta di «Aggiungi una voce».
6. Un mese senza piano (1440 chiaro).
7. Sotto 1024: 768 e 414.
8. Per confronto, il risultato con la torta della issue (scartato, sezione 9).

I dati: novembre 2026, «Stipendio» 1.850 €, «Rimborso spese» 120 €. Voci: Affitto
(abbonamento) 650, Alimentari (spesa) 280, Trasporti (spesa) 60, Streaming
(abbonamento) 45, Fondo emergenza (risparmio) 200, ETF (investimento) 150, «Regalo
per Sara» (riga libera, spesa) 40. Ti resterebbero 545 € (28%). Le parti, col resto
maggiore: Spese 380 € (19%), Abbonamenti 695 € (35%), Risparmi 200 € (10%),
Investimenti 150 € (8%).

## 9. Cosa cambia rispetto alla issue, e nella v2

- **La torta diventa le parti con la barra** (D23). La v2 l'ha deciso dopo la issue:
  nome, importo e parte si leggono insieme, e nessuno deve riconoscere una sfumatura.
  La tavola 8 la mette accanto, per vederlo.
- **Le parti sono per tipo**, non «spese · da parte · non assegnato»: «spese» lì
  conteneva anche gli abbonamenti (il glossario lo vieta), e «da parte» mescolava due
  colori. «Non assegnato» non è una riga: è la cifra, e sarebbe stato lo stesso
  numero due volte (v2 §11).
- **Il secondo gruppo si chiama «Come le dividi»**, non «Uscite».
- **«Compila dal mese» diventa «Compila da ricorrenti e budget»**: un comando dice
  cosa succede (v2 §11).
- **D32, da scrivere nella v2 se le tavole vanno bene**: Pianifica è l'unica tabella
  da compilare dell'app. Righe di pietra con i campi dentro la riga, e il salvataggio
  lasciando il campo; nessun altro posto la imita. Scartato: un pannello per ogni riga
  (il foglio si compila di fila, una cella dopo l'altra).

## 10. Cosa resta fuori

Quello della issue (§ 13): il 50/30/20, i saldi di inizio e fine, il riordino col
trascinamento, il telefono, il coach.
