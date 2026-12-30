# Scheda — Pianifica: come dividere le entrate del mese

> Il progetto è la issue #146: le decisioni del 2026-11-03 restano, tranne il telefono, che
> Jomar ha voluto il 2026-12-26. Questa scheda la porta nella v2
> (`docs/design/zen-glass-v2.md`): materiali, pezzi, parole. Dove la issue e la v2 non
> coincidono, vince la v2, e la sezione 9 dice cosa cambia e perché. Le tavole sono sul
> canvas «Seichi · Pianifica».

## 1. Che cos'è

Arriva un'entrata, e prima di spenderla si prova a dividerla: si scrivono le entrate
attese e le voci in cui finiranno (l'affitto, la spesa, ciò che va da parte), e accanto
si vede quanto resterebbe. È il foglio «Budget mensile» usato finora, dentro Seichi.

- **È una prova**: non cambia i movimenti né i budget. La pagina lo dice sotto il titolo.
- **Un piano per mese**, copiabile dal mese prima.
- **Su ogni schermo, in due forme.** Dove c'è posto è una tabella da compilare di fila;
  sul telefono è un elenco da leggere, e un tocco su una riga la apre per cambiarla.
  Perché: sul telefono la si guarda spesso e la si ritocca ogni tanto.

## 2. Dove vive

- **`/pianifica`**, nella barra laterale (#295) fra le pagine che si guardano ogni
  tanto: Investimenti, Analisi, **Pianifica**, Viaggi. Analisi guarda il mese
  passato, Pianifica quello che viene: stanno accanto.
- **Sotto 1024 la porta è in home**, sotto la card di Analisi: un gruppo di pietra con una
  riga sola (`CommandRow`, `trailing="page"`), «Pianifica» e sotto «Dividi le entrate del
  mese». Niente numero, quindi niente da leggere e niente stato d'errore. La barra in
  basso non la riceve: ha già cinque posti.
- La freccia indietro porta in home e c'è solo sotto 1024, come in Analisi
  (`backHref="/" backPhoneOnly`).

## 3. La pagina, dall'alto

**L'intestazione** (`PageHeader`): «Pianifica» e, come comando di destra, il mese con le
due frecce («‹ Novembre 2026 ›»). La maiuscola perché sta da solo, come nel calendario e
nel report. La freccia di destra sporge di 12, come quella indietro a sinistra: è il segno
disegnato ad allinearsi al margine, non il bersaglio da 44. Sotto il titolo, in
didascalia: «È una prova: non cambia i movimenti né i budget.» In un mese cominciato, con un
piano, la frase continua: «Con il previsto vedi ciò che hai registrato finora, su tutti i conti.»

Sul telefono il mese scende sotto il titolo, in una pastiglia di pietra larga quanto la
pagina, con le frecce ai due capi. Perché: accanto al titolo «‹» sarebbe uguale alla
freccia indietro, a pochi centimetri da lei.

**Il risultato**, l'unico vetro della pagina (`GlassCard`, D12), sempre in cima o accanto:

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
- **A mese finito**, sotto la cifra, com'è andata: «Ti sono rimasti € 87,00.», o «Hai superato le
  entrate di € 15,00.» nell'inchiostro aka. La cifra grande resta quella del piano.
- «Usa come budget» (PR C), un secondario sotto le parti; dove la card si divide in due,
  sotto la cifra.

**I due gruppi**, di pietra (`StoneGroup`) con il loro titolo (`SectionTitle`), uguali in
tutte e due le forme:

- **Entrate**, una riga per entrata, e «Aggiungi un'entrata»; **Come le dividi**, una riga
  per voce, e «Aggiungi una voce». Fra le righe e «Aggiungi» c'è il totale («In tutto»),
  neutro; quello delle voci ha sotto la sua parte, che con «Ti resterebbero» fa 100.
- **Una riga collegata** a una categoria ha la sua icona (`CategoryIcon`, nel colore
  del tipo) e il suo nome attuale. **Una riga libera** ha un punto nel colore del tipo al
  posto dell'icona, il nome scritto a mano e il tipo scelto da un menu (Spesa, Abbonamento,
  Risparmio, Investimento), partendo da Spesa.
- **Una categoria sta nel piano una volta sola** (lo vieta anche il database): fra quelle
  da aggiungere non si ripropone. Per le voci le categorie stanno in quattro gruppi, uno
  per tipo, con il nome del tipo sopra; in fondo «Scrivi un nome», per una riga libera.

Sotto i due gruppi, in una riga sola, **«Compila da ricorrenti e budget»** (PR C), con
«Aggiunge ciò che manca, non toglie niente». Perché: si può copiare il piano del mese prima,
o scrivere le entrate, e poi chiedere a Seichi il resto. Se non manca niente lo dice.

Nello stesso gruppo, sotto, **«Svuota il piano»** (PR E, #373), nell'inchiostro aka e solo se c'è
almeno una riga. Al tocco la riga diventa la domanda («Togliere tutte le righe di dicembre?», e sotto
«I tuoi budget e i movimenti non cambiano.») con «Annulla» e «Svuota il piano» (`ConfirmActions`),
portata sopra la barra in basso. Dopo, il mese è di nuovo senza piano.

### La tabella, da 560 di contenuto

- Sopra le colonne, in didascalia: «Entrata» o «Voce», «Previsto» e, in un mese cominciato,
  «Effettivo» («Effettivo finora» se non è finito). È una tabella vera (`<table>`, `th scope`), e
  il cestino ha la sua intestazione nascosta. «Previsto» sta sopra le cifre, non sopra il
  bordo del campo.
- **Il tipo e la parte stanno sotto il nome** («Spesa · 14%»), in ogni mese (PR D): cinque colonne
  in 575 non ci stanno. Il tipo di una riga libera si cambia dal suo punto, che è un bottone.
- Importo, effettivo e cestino hanno una larghezza fissa; il nome prende il resto e si
  accorcia, l'importo mai.
- **L'importo si scrive nella riga**, come il limite globale (`GlobalBudgetSection`):
  campo a 16, allineato a destra, `inputMode` della valuta. A riposo ha i centesimi; col
  fuoco è il numero da scrivere, già selezionato. Si salva lasciando il
  campo, e Tab passa al campo dopo. Se il salvataggio non riesce, l'errore sta sotto
  il nome della voce («Non salvato: è tornato l'importo di prima. Riprova.») e il campo
  torna al valore salvato: mai una cella che mostra ciò che non c'è.
- **Togliere** una riga: due tocchi, come per le ricevute (`AttachmentPicker`). Il
  primo trasforma il cestino in «Conferma», pastiglia piena d'aka con `--on-accent`; il
  secondo, passato `ARM_MS`, toglie. Intanto l'effettivo si nasconde: la pastiglia gli sta sopra.
- **L'effettivo si legge, non si scrive**: la cifra e sotto, in didascalia, la distanza dal previsto
  («restano € 92,60», «€ 32,75 in più») e «di cui viaggio € 20,00». Una riga libera ha «—» e «senza
  categoria».
- **«Fuori dal piano»**, dopo le voci: i movimenti di categorie che il piano non ha, coi loro nomi.
  Ciò che è rientrato da una vendita ha una riga sua. Il totale li comprende.
- **Aggiungere** apre la scelta in una tendina (`ChoiceMenu`).
- **Una voce collegata a una spesa con un limite** lo dice sotto il nome: «Limite attuale
  € 250,00» (PR C, insieme a «Usa come budget» che lo cambierebbe).
- **Righe da 56**, bersagli da 44: l'iPad si usa col dito. Il bersaglio di un campo è tutto
  il suo riquadro (`<label>`), non la riga di testo.

### L'elenco, sotto 560 di contenuto

- Una riga è una `ShareRow` senza barra: icona, nome e importo neutro; sotto, il tipo a
  sinistra e la parte a destra. Un'entrata non ha la seconda riga. Tutta la riga si tocca.
- **In un mese cominciato** la cifra è l'effettivo, con la barra sul previsto; sotto, «Previsto
  € 280,00» e la distanza. Il pannello ha «Effettivo finora € 187,40, di cui viaggio € 64,00».
- **Un tocco apre il pannello** (`BottomSheetShell` v2), col nome della voce e sotto il
  tipo. «Importo previsto» ha il fuoco. Una riga libera ha prima «Nome» e «Tipo».
- **Sotto il campo la frase viva**: «Ti resterebbero € 575,00.», con la cifra in testo
  principale a 500, o «Superi le entrate di € 15,00.» nell'inchiostro aka. Perché: il
  pannello e la tastiera coprono il risultato, che è il motivo per cui si scrive.
  `aria-live="polite"`, e alta sempre una riga: niente si sposta mentre si digita.
- «Salva nel piano» è un `SaveButton`. Sotto, «Togli dal piano» nell'inchiostro aka: al
  tocco i due bottoni diventano «Annulla» e «Togli dal piano» (`ConfirmActions`).
- «Limite attuale» qui sta nel pannello, sotto la frase viva (PR C).
- **Aggiungere** sono due passi nello stesso pannello: la scelta, con «Scrivi un nome»
  fermo in fondo, e l'importo, con la freccia per tornare e «Aggiungi al piano».

**Un mese senza piano**: al posto dei gruppi il titolo «Novembre non ha ancora un
piano», una riga sotto («Scrivi le entrate che aspetti e come vuoi dividerle, oppure
parti da ciò che Seichi sa già.») e un gruppo di pietra con tre comandi (`CommandRow`,
`trailing="none"`: agiscono lì, non aprono una pagina): «Inizia da zero», «Copia il piano
di ottobre» (solo se c'è; sotto, «2 entrate e 7 voci, con gli importi di ottobre», con
`plural()`), «Compila da ricorrenti e budget» (PR C; sotto, «Le ricorrenti di novembre e i
budget mensili»). Sul telefono quelle righe vanno a capo invece di troncarsi. Il risultato
non c'è ancora: niente vetro vuoto. Un piano rimasto senza righe è un mese senza piano.

**Una lettura fallita** è `LoadError` con «Riprova», mai il mese senza piano: inviterebbe
a rifare un piano che esiste (#124). Se mancano solo i movimenti il piano resta, senza effettivo, e
sopra lo dice un `LoadError`.

## 4. Le larghezze

La forma della riga dipende dalla larghezza del **contenuto**, non dello schermo
(`@container`, `@min-[560px]`): a 1280 la tabella è più stretta che a 1024.

| schermo | cosa si vede |
|---|---|
| telefono | il risultato in cima, poi i due elenchi |
| da 560 di contenuto (iPad in verticale, 1024) | il risultato in cima, diviso in due: la cifra a sinistra, le parti a destra; poi la tabella. Non è `sticky`: alto 200, su un portatile coprirebbe un terzo della tabella |
| da 1280 (`xl:`) | due colonne: la tabella e, a destra, il risultato `sticky` |

- Da 1280 la card è larga 320, e cresce fino a 420 solo quando la tabella ha i suoi 652:
  `clamp(320px, 100% - 684px, 420px)`. A 1280, con la barra di scorrimento, alla tabella
  restano 575: è da lì che viene la soglia di 560.
- L'iPad in verticale ha la barra in basso e la tabella: l'unica pagina sotto 1024 che
  non è quella del telefono (stili.md, «Telefono, tablet, desktop»). Perché: a 728 di
  contenuto la tabella ci sta, ed è lo schermo su cui la si compila volentieri.
- Una forma sola è nel documento coi suoi campi: l'elenco non ne ha, li ha il pannello.
- Il contenitore è quello delle pagine da `lg:` (`lg:max-w-360`, D22).

## 5. I numeri

- In centesimi interi, formattati solo alla fine (`formatMoney`): niente «€ -0,00».
- **Ti resterebbero** = totale delle entrate − totale delle voci. Il piano non usa le
  parole dei numeri dell'app per i suoi totali: «In tutto», non «Uscite» né «Flusso».
- La frase viva del pannello e la card vengono dalla stessa funzione: quella col valore
  scritto al posto di quello salvato.
- Le percentuali sono sul totale delle entrate, e quelle della card (le parti più
  «Ti resterebbero») sommano a 100: resto maggiore, o tre «33%» sembrano un errore.
- Con più voci che entrate le parti si dicono sul totale delle voci, e sommano a 100
  da sole.
- **L'effettivo** (`lib/plan-actuals.ts`) è la somma dei movimenti del mese per categoria e tipo, su
  tutti i conti, con la finestra di Analisi (`periodWindow()`): le cifre sono le stesse. I
  trasferimenti non ci sono, un disinvestimento si toglie dal suo investimento, la mia parte di un
  viaggio c'è.
- **La distanza è un avviso** (aka) solo se una spesa o un abbonamento supera il previsto, o se a mese
  finito è entrato meno. Nel mese in corso, finché non si muove niente, non c'è.
- Una riga a zero è ammessa («Regali € 0,00» è un promemoria): conta zero, ha «0%».

## 6. Le parole

| dove | it | en |
|---|---|---|
| titolo | Pianifica | Plan |
| la porta in home | Pianifica · Dividi le entrate del mese | Plan · Split the month's income |
| sotto il titolo | È una prova: non cambia i movimenti né i budget. | It's a rehearsal: it doesn't change your transactions or budgets. |
| la cifra | Ti resterebbero | You'd have left |
| sotto la cifra | {pct} delle entrate | {pct} of your income |
| oltre | Superi le entrate di | You're over your income by |
| sotto la cifra, oltre | Qui sotto, le parti sono sul totale delle voci, non sulle entrate. | Below, the shares are of your items' total, not of your income. |
| nessuna entrata | Aggiungi un'entrata per vedere come dividerla. | Add your income to see how to split it. |
| i due gruppi | Entrate · Come le dividi | Income · How you split it |
| le colonne | Entrata · Voce · Previsto · Effettivo · Effettivo finora | Income · Item · Planned · Actual · Actual so far |
| il totale | In tutto | Total |
| aggiungere | Aggiungi un'entrata · Aggiungi una voce · Scrivi un nome | Add income · Add an item · Type a name |
| il pannello | Importo previsto · Nome · Tipo · Salva nel piano · Aggiungi al piano | Planned amount · Name · Type · Save to the plan · Add to the plan |
| la frase viva | Ti resterebbero {amount}. · Superi le entrate di {amount}. | You'd have {amount} left. · You're over your income by {amount}. |
| il limite | Limite attuale {amount} | Current limit {amount} |
| la distanza | {amount} in più · {amount} in meno · restano {amount} · mancano {amount} | {amount} more · {amount} less · {amount} left · {amount} to go |
| l'effettivo, il resto | di cui viaggio {amount} · senza categoria · Fuori dal piano · Previsto {amount} | nel dizionario, `plan.ofWhichTrip` e seguenti |
| a mese finito | Ti sono rimasti {amount}. · Hai superato le entrate di {amount}. | You had {amount} left. · You went over your income by {amount}. |
| movimenti non letti | Non è stato possibile leggere i movimenti: per ora vedi solo il previsto. | `plan.actualsError` |
| non salvato | Non salvato: è tornato l'importo di prima. Riprova. | Not saved: the previous amount is back. Try again. |
| non salvato, nome o tipo | Non salvato: la riga è tornata com'era. Riprova. | Not saved: the row is back as it was. Try again. |
| togliere | Togli dal piano · Conferma; per lo screen reader Togli {nome} dal piano | Remove from the plan · Confirm; Remove {name} from the plan |
| mese senza piano | {Mese} non ha ancora un piano · Scrivi le entrate che aspetti e come vuoi dividerle, oppure parti da ciò che Seichi sa già. | {Month} doesn't have a plan yet · Write the income you expect and how you want to split it, or start from what Seichi already knows. |
| i tre comandi | Inizia da zero · Copia il piano di {mese} · Compila da ricorrenti e budget | Start from scratch · Copy {month}'s plan · Fill from recurring and budgets |
| sotto i comandi | {entrate} e {voci}, con gli importi di {mese} · Le ricorrenti di {mese} e i budget mensili | {income} and {items}, with {month}'s amounts · {Month}'s recurring and the monthly budgets |
| «Compila» su un piano iniziato | Aggiunge ciò che manca, non toglie niente · Non manca niente: le ricorrenti e i budget di {mese} ci sono già. | Adds what's missing, removes nothing · Nothing's missing: {month}'s recurring and budgets are already here. |
| svuotare | Svuota il piano · Togliere tutte le righe di {mese}? · I tuoi budget e i movimenti non cambiano. | Empty the plan · Remove all of {month}'s rows? · Your budgets and transactions don't change. |
| non svuotato | Non svuotato: il piano è tornato com'era. Riprova. | Not emptied: the plan is back as it was. Try again. |
| ciò che «Compila» salta | Da scrivere a mano, perché il budget non è mensile: {nomi}. | nel dizionario, `plan.skipped` |
| «Usa come budget», il riepilogo | Usa il piano di {mese} come budget · Vale da subito. · Vale dal 1° {mese}: fino ad allora non cambia niente. | nel dizionario, `plan.budget*` |
| lì, una categoria | € 250,00 → € 300,00 · Nuovo: {amount} · Invariato: {amount} · Era {amount} a settimana: diventa mensile. | `plan.budget*`, `plan.was*` |
| lì, il resto | Non diventano budget: {nome} ({tipo}), … | `plan.notBudgets` |

«Togli» e non «Elimina»: la categoria resta, esce solo dal piano. «Previsto» si accorda
con «importo», nella tabella e nel pannello: «Previste» stava bene accanto alle entrate e
male accanto a «Affitto».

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

1. 1440 chiaro: un piano pieno, due colonne. 2. 1440 sumi.
3. Telefono: la pagina. 4. Telefono, sumi.
5. Telefono, il pannello di una riga: una voce collegata, una libera che supera le
   entrate, la conferma per togliere.
6. Telefono, aggiungere una voce: la scelta, poi l'importo.
7. Telefono, un mese senza piano, e la porta in home.
8. iPad in verticale: la tabella con la barra in basso.
9. 1024 chiaro: il risultato in cima. 10. 1024 sumi.
11. Il risultato in tre stati («Ti resterebbero», «Superi le entrate di», nessuna
    entrata); due righe (un importo non salvato, il primo tocco sul cestino); il menu
    del tipo di una riga libera; la scelta di «Aggiungi una voce».
12. Un mese senza piano, al computer.
13. Per confronto, il risultato con la torta della issue (scartato, sezione 9).

I dati: novembre 2026, «Stipendio» € 1.850, «Rimborso spese» € 120. Voci: Affitto
(abbonamento) 650, Alimentari (spesa) 280, Trasporti (spesa) 60, Streaming
(abbonamento) 45, Fondo emergenza (risparmio) 200, ETF (investimento) 150, «Regalo
per Sara» (riga libera, spesa) 40. Ti resterebbero € 545 (28%). Le parti, col resto
maggiore: Spese € 380 (19%), Abbonamenti € 695 (35%), Risparmi € 200 (10%),
Investimenti € 150 (8%).

## 9. Cosa cambia rispetto alla issue, e nella v2

- **Il telefono c'è.** La issue lo escludeva perché una tabella lì non si compila: non
  c'è la tabella, c'è l'elenco.
- **La torta diventa le parti con la barra** (D23). La v2 l'ha deciso dopo la issue:
  nome, importo e parte si leggono insieme, e nessuno deve riconoscere una sfumatura.
  La tavola 13 la mette accanto, per vederlo.
- **Le parti sono per tipo**, non «spese · da parte · non assegnato»: «spese» lì
  conteneva anche gli abbonamenti (il glossario lo vieta), e «da parte» mescolava due
  colori. «Non assegnato» non è una riga: è la cifra, e sarebbe stato lo stesso
  numero due volte (v2 §11).
- **Il secondo gruppo si chiama «Come le dividi»**, non «Uscite».
- **«Compila dal mese» diventa «Compila da ricorrenti e budget»**: un comando dice
  cosa succede (v2 §11).
- **Cinque PR, non tre**, perché ognuna sia un prodotto finito a ogni larghezza:
  - **A**, la pagina su ogni schermo nella forma dell'elenco col pannello: il risultato,
    aggiungere, cambiare, togliere, copiare il mese prima, le due porte;
  - **B**, la tabella da 560 di contenuto;
  - **C**, «Compila da ricorrenti e budget», «Limite attuale» e «Usa come budget»;
  - **D**, la colonna «Effettivo»;
  - **E**, «Svuota il piano» (#373), chiesta dopo.
- **La D32, scritta nella v2**: Pianifica è l'unica tabella da
  compilare dell'app, e solo dove c'è posto. Da 560 di contenuto i campi stanno nella riga
  e si salvano lasciandoli; sotto, la riga si legge e si cambia nel suo pannello, come
  ovunque sul telefono. Scartati: i campi nella riga anche sul telefono (la tastiera copre
  il risultato, e quattro colonne non lasciano bersagli da 44); una tabella che scorre di
  lato; il pannello per ogni riga anche al computer, dove il foglio si compila di fila.

## 10. Cosa resta fuori

Quello della issue (§ 13), telefono escluso: il 50/30/20, i saldi di inizio e fine, il
riordino col trascinamento, il coach.
