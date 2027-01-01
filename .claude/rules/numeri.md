---
paths:
  - "lib/totals.ts"
  - "lib/dates.ts"
  - "lib/amount.ts"
  - "lib/thousands.ts"
  - "lib/transaction-utils.ts"
  - "lib/budget.ts"
  - "lib/recurring.ts"
  - "lib/read-all.ts"
  - "lib/analytics.ts"
  - "lib/chart-scale.ts"
  - "app/**/action.ts"
  - "app/**/analisi/**"
  - "app/**/investimenti/**"
  - "app/**/risparmi/**"
  - "app/**/conti/**"
  - "app/**/transazioni/**"
  - "components/features/HomeHero.tsx"
  - "components/features/HomeSaved.tsx"
  - "components/features/HomeTrend.tsx"
  - "components/features/HideableAmount.tsx"
  - "components/features/Flow*.tsx"
  - "components/features/Analytics*.tsx"
  - "components/features/SpendingByCategory.tsx"
  - "components/features/SpendingCalendar.tsx"
  - "components/features/FixedOutflowsLink.tsx"
  - "components/features/BudgetGroup.tsx"
  - "components/features/GlobalBudgetSection.tsx"
  - "components/features/InvestmentsOverview.tsx"
  - "components/features/RecentMovements.tsx"
  - "lib/investments.ts"
  - "components/features/*Chart.tsx"
  - "components/UI/TransactionForm.tsx"
---

# Numeri, date e importi

Storia: `docs/storia/fase-20a-conti`, `fase-20b-trasferimenti`,
`fase-21b-disinvestimento`, `issue-121-numeri`, `issue-119-importi`,
`fase-17-budget-notifiche`, `fase-24a-disponibile`, `issue-009-lista-movimenti`,
`fase-30i-investimenti`, `fase-30j-analisi`, `issue-168-calendario-spese`.

## Che cosa conta un numero

1. **Ogni definizione sta in un posto solo.** Flusso, uscite e disponibile stanno
   in `lib/totals.ts`: da totali aggregati (`flussoDaTotali()`…) e da righe
   (`totaliDaRighe()`, che passa dalle stesse funzioni). Prima di scrivere un
   filtro sui tipi, cerca se la definizione esiste già: tre `filter` scritti a
   mano erano tre numeri diversi.
2. **I tipi e il saldo**:
   - `entrata` e `disinvestimento` aumentano il saldo del conto;
   - gli altri tipi lo diminuiscono;
   - un trasferimento lo sposta da un conto all'altro.

   Home e `/analisi` sono viste di flusso: i trasferimenti non ci entrano, e il
   filtro conto guarda l'origine (`account_id`).
3. **Il segno dipende da chi guarda** (`amountSign()`).
   - Con un conto davanti la lista è un estratto conto, e il ramo della
     destinazione viene prima del tipo.
   - Senza un conto il trasferimento è neutro, con la freccia.
4. **Un movimento senza categoria non sparisce da un totale** che un'altra
   schermata include: c'è una fetta e una posizione «Senza categoria», aggregate
   per id.
5. **Investimenti** (`riepilogoInvestimenti()`, `lib/investments.ts`: capitale
   versato netto, per posizione e per tipologia):
   - `investment_type` lo scrive solo l'import; NULL e `altro` dicono la stessa
     cosa, «non si sa», e non rendono mista una posizione;
   - una posizione negativa si mostra col suo segno, ma la parte di ognuna è sul
     totale delle sole positive, e un'unica positiva non ha parte;
   - posizioni e tipologie hanno due denominatori diversi;
   - «Acquisti di questo mese» è `investimentiMese` della home: i soli
     `investimento`, senza togliere le vendite, sul mese del server come lì.
     Perché: la riga della home porta a questa pagina, e due definizioni
     divergono nel mese in cui si vende.
   - l'elenco accanto al capitale legge con `soloOrigine`: le stesse righe che il
     capitale somma.
6. **Un disinvestimento prende una categoria di tipo `investimento`**
   (`categoryTypeFor()`), ovunque: form, import, filtri e server.
7. **I residui si arrotondano al centesimo, con `|| 0`**: 100,10 + 200,20 −
   300,30 non fa zero, e `-0` diventa «-0,00».
8. **Un tipo di movimento nuovo vuole prima l'audit di ogni consumatore** di
   `transactions` (vedi `database.md`).

## Confronti e periodi

1. **Un confronto si calcola sullo stesso tratto del numero che affianca.**
   - Sta solo in Analisi, **in denaro e sempre neutro** (D25). Perché: il flusso
     passa per lo zero, e lì una percentuale inganna («↑ 188%») o sparisce.
   - Mese e anno si confrontano a parità di giorni, fino all'ultimo giorno con un
     movimento se è oltre oggi (`endOfDayInMonth()`); la settimana è già intera.
   - Le categorie usano il tratto del flusso (`FlowSummary.compared`), mai uno loro.
     Perché: con lo stipendio già registrato al 27 la stessa pagina chiamerebbe «lo stesso
     periodo» due periodi diversi (#168).
   - «Il tuo primo mese» prende il posto del confronto solo se prima non c'è nessun
     movimento, di nessun tipo e su nessun conto: «il tuo» parla della persona.
2. **La finestra di un periodo viene da `periodWindow()`**
   (`lib/transaction-utils.ts`), in Movimenti e in Analisi. Perché: le parti del
   flusso aprono la lista, e le righe devono sommare il numero toccato; scritti
   due volte, i «7 giorni» erano otto di qua e sette di là. Una finestra con un
   numero accanto è chiusa anche in fondo.
3. **I periodi dei budget sono di calendario**: la settimana da lunedì, il mese
   dal 1°, l'anno solare.
   - La data la manda il client.
   - `set_budget()` calcola `valid_from`.
   - Un cambio di periodo vale subito.
   - Il piano di un mese diventa budget solo con «Usa come budget»: mai il globale, mai un
     mese passato. Perché: `set_budget()` toglierebbe righe allo storico (#146).
4. **Le date**:
   - `transactions.date` è un timestamp senza fuso;
   - l'oggi e i confini dei periodi vengono dal client (`ClientClock` porta la
     data e lo scostamento del fuso);
   - un «Oggi» o «Ieri» in un client component viene da `useClientToday()`, mai
     da `new Date()`: il componente si rende anche sul server, in UTC, e dopo
     mezzanotte i due testi rompono l'idratazione (`issue-173-ricorrenti-esito`);
   - i confronti passano da `dbInstant()`, mai come stringhe: `2026-10-01T00:00:00`
     è «minore» di `…00.000Z`.
5. **Ricorrenti**:
   - la prima esecuzione di una regola con partenza passata è l'occorrenza più
     recente già dovuta, alla sua data (`firstRunForNewRule`);
   - «Ripeti» solo sui tipi ammessi da `recurring_rules_type_check`
     (`canRepeat()`);
   - riprendere una regola su un conto archiviato si rifiuta;
   - le volte che cade in un mese le conta `occurrencesInMonth()`: da `next_run` per ciò che
     manca, da `start_date` per il mese intero.
6. **Un tetto suggerito non supera il disponibile**: è il disponibile stesso,
   troncato ai decimali della valuta (30f): i centesimi in euro, l'intero in
   yen. Un tetto si abbassa, non si alza: mai un arrotondamento per eccesso.

## Importi scritti a mano

1. **O si legge il numero che la persona intendeva, o si dice che non si legge**
   (`parseAmountInput()` in `lib/amount.ts`):
   - virgola e punto sono entrambi decimali;
   - l'ambiguo («1.200») lo decide la lingua;
   - più decimali di quanti ne abbia la valuta sono un errore: oltre il
     secondo, o già il primo in yen (`currencyDecimals()`, #171);
   - uno zero davanti non è mai un gruppo di migliaia.
2. **Un campo importo**:
   - è `type="text"` con `inputMode={amountInputMode(currency)}`: `decimal`, o
     `numeric` per una valuta senza decimali;
   - distingue vuoto da illeggibile;
   - si valida PRIMA di qualunque scrittura.
3. **I due parser divergono di proposito.** Quello dell'import (`parseAmount`)
   legge sempre come migliaia un separatore seguito da tre cifre, perché un file
   arriva da chiunque. Condividono solo `couldBeThousandsGroup()`
   (`lib/thousands.ts`).
4. **Il tastierino è un campo vincolato** (`applyAmountKey`): non entrano né il
   terzo decimale né la nona cifra intera, e in yen nemmeno il separatore. Un
   importo che può comunque arrivarci (un movimento coi centesimi riaperto dopo
   il passaggio allo yen) si spiega sotto la cifra, non si arrotonda.
   Un tasto passa da `isDuplicatePress()`, qui e nel PIN. Perché: sul telefono un
   tocco solo può consegnare due click (`fase-viaggi-contanti`). In uno scenario lo
   stesso tasto due volte vuole `click({ delay: 100 })`, o il robot ne perde uno.

## Letture lunghe

1. **`readAll()` per ogni lettura che può superare 1000 righe**, con ordinamento
   totale su `id`. Il blocco interno (500) resta sotto il tetto di PostgREST, o
   una pagina tagliata dal server sembrerebbe la fine dei dati.
2. **Le liste paginano chiedendo una riga in più**, così `hasMore` lo decide il
   server; si ordina per `date` e poi per `id`.
3. **La ricerca carica il periodo fino a `SEARCH_SCAN_LIMIT`**, e dice quante
   righe ha guardato.
