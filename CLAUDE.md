# Seichi (整地) — app personale di budgeting

<!-- Per chi mantiene questo file (i commenti HTML non entrano nel contesto di Claude Code).
CLAUDE.md entra INTERO in ogni sessione: ci va solo ciò che serve prima di sapere quale file si
aprirà. Il resto sta in .claude/rules/ (si carica coi file dell'area) e in docs/storia/. Sotto
le 200 righe, come consiglia la documentazione di Claude Code. -->

PWA di budgeting personale: Next.js 16 (App Router), TypeScript strict, Tailwind CSS v4,
Supabase (Postgres, Auth, Storage), Zustand, Recharts, Serwist, su Vercel. In produzione su
https://seichi-app.vercel.app. La sviluppa e la usa Jomar; le registrazioni non sono
aperte al pubblico (#40).

## Prima di scrivere codice

1. **Questo non è il Next.js che conosci**: `proxy.ts` al posto di `middleware.ts`,
   Turbopack anche in build, `error.tsx` riceve `retry`. Leggi prima la guida pertinente in
   `node_modules/next/dist/docs/`, e rispetta gli avvisi di deprecazione. Vale per ogni
   libreria: la forma di un'API si legge nella versione installata, non si ricorda.
2. **Controlla che la regola dell'area sia arrivata.** Quelle di `.claude/rules/` si caricano
   aprendo un loro file con Read, Edit o Write, o con un `cat` o un `grep` su quel file solo.
   Con una pipe, più file insieme, `sed -i` o uno script non contarci: leggi tu la regola.
3. **Prima di cambiare un'area, leggi la sua storia**: l'indice è `docs/storia/README.md`.
   Lì ci sono le decisioni prese con Jomar e i difetti già pagati, e ripeterne uno è il
   rischio più alto di questo progetto. Un commento che cita una sezione di CLAUDE.md
   che qui non c'è («Fase N», «Auth Flow») parla di quei file.
4. **Lingua**: commenti, commit, PR, issue e documentazione in italiano; colonne del
   database in inglese; ogni testo per l'utente nei dizionari (`lib/i18n/dictionaries/`,
   `it.ts` è la fonte).

## Comandi e collaudo

```bash
npm run dev                 # porta 3000 (di solito ne gira già uno)
npm run lint                # e `npx tsc --noEmit`
npm test                    # Vitest, le funzioni pure di lib/
npm run build
npm run audit:tokens        # classi e token di colore; vuole una build
npm run audit:pwa-cache     # cosa mette in cache il service worker; vuole una build
# end-to-end, su un Supabase LOCALE in Docker, mai la produzione
npm run e2e:db              # avvia il database, ricostruito dalle migration
npm run e2e:build           # l'app contro quel database (sovrascrive .next)
npm run test:e2e            # Playwright
npx supabase test db        # le prove pgTAP, sullo stesso database
npm run db:types            # rigenera types/database.ts dopo una migration
```

La CI esegue tutto su ogni PR. Per guardare l'app vera c'è lo skill `collauda-app`, con un
account usa e getta: mai chiedere cookie o password a Jomar. Lì il database è di
produzione, e il collaudo finisce quando i dati sono come li ha trovati.

## Regole che valgono ovunque

Se un caso non è coperto, decidi in base al perché. Il dettaglio è nelle regole d'area.

### Dati, sicurezza, server

1. **Ogni tabella ha RLS**, una policy per operazione nella forma `(select auth.uid())`.
   Eccezione: un registro che nessun client deve toccare (`job_runs`, `push_deliveries`) ha RLS
   accesa e zero policy, e la migration dice perché.
2. **`anon` non ha privilegi in `public`** (#154). Un grant si dà a un oggetto e a un
   privilegio, in una migration che lo motiva; l'unico è `daily_job_health()`.
3. **Ogni scrittura passa da una Server Action.** Dal browser partono solo le letture di
   conti e categorie dei moduli (#150). Unica route che scrive dati: `/api/elimina` (`eliminare.md`).
4. **L'utente si legge con `requireUser()`** (`lib/auth.ts`): claims verificate in locale,
   zero rete. Il dato vivo (`auth.getUser()`, `requireLiveUser()`, `getAccountContext()`)
   solo nei casi elencati in `server.md`.
5. **Le operazioni sensibili riautenticano dentro ogni action** con `signInWithPassword`:
   lo stato del passo precedente vive nel client.
6. **Nessun testo del server arriva a schermo**: `genericError()`, `authErrorMessage()`. Un
   guasto si registra con `logServerError()` o `logClientError()`, mai con `console.error`,
   perché i log di Vercel non li legge nessuno. Mai l'SDK di Sentry (`server.md`).
7. **Un valore dell'utente non diventa sintassi**: né in un filtro di PostgREST
   (`isAccountId()`), né come formula in un CSV.
8. **`profiles` si scrive con `upsert`, mai con `update`**: un update su zero righe non è un
   errore, e l'app direbbe «salvato» a vuoto.
9. **La configurazione di Supabase sta in `.env.local`, mai nel codice.** ⚠️ La sua chiave
   segreta non va nell'ambiente di Vercel: scavalca la RLS su tutto, e l'app non la usa.
10. **Il proxy è una comodità di navigazione, non il perimetro**: ogni pagina e ogni action
    si autentica da sé, perché un'action si raggiunge con una POST.
11. **Un'azione che costa (upload, import, export) consuma un posto del suo tetto**
    (`consumeRateLimit()`), dopo i controlli gratuiti e prima del lavoro (#161).

### Numeri

1. **Denaro**: `numeric(10,2)` nel database, mai float; a schermo solo `formatMoney`
   (`lib/i18n/format.ts`); scritto a mano solo tramite `lib/amount.ts`, e
   `isStorableAmount()` nelle action.
2. **La valuta è quella del profilo, per tutto l'account, e Seichi non converte** (#171):
   cambiarla cambia il simbolo, non i numeri. Decide anche i decimali: lo yen non ne ha.
   Unica eccezione le spese di un viaggio, convertite una volta sola, alla scrittura. Quanto al
   giorno nella valuta del posto è un'indicazione a schermo, non un importo (`viaggi.md`).
3. **Un numero mostrato in due posti viene dalla stessa funzione** (`lib/totals.ts`,
   `periodWindow()`). Una differenza di ambito è ammessa solo se la pagina la dichiara («su
   tutti i conti»).
4. **Nessun totale memorizzato** (speso, saldo, risparmiato, conteggi): si calcola alla
   lettura, o diverge al primo punto di scrittura dimenticato.
5. **Una lettura che può superare 1000 righe passa da `readAll()`** (`lib/read-all.ts`),
   ordinata su una chiave univoca: PostgREST tronca in silenzio.
6. **L'oggi lo dice il client**, perché il server è in UTC: data e fuso arrivano dal browser
   (`ClientClock`, `todayLocalISO()`), e i confronti con `transactions.date` passano da
   `dbInstant()`.

### Interfaccia

1. **Il testo colorato usa l'inchiostro** (`--ink-*`, `TIPO_INK`), mai l'accento, che sul
   chiaro sta a 3:1; sopra un riempimento d'accento `--on-accent`, mai `#fff`.
2. **Mai un `border` su un elemento arrotondato**: gli anelli (`ring-border`,
   `card-shadow-ring`), o Firefox disegna quadrati agli angoli (#81).
3. **Classi Tailwind scritte per intero**: mai `bg-${colore}`, né una classe incollata a `${`.
4. **Una lettura fallita non è uno stato vuoto**: `LoadError`, mai `EmptyState`, che
   inviterebbe a duplicare dati che esistono (#124).
5. **I pannelli si montano e si smontano**, con una `key` per record: niente prop `isOpen`.
6. **Ogni animazione dichiara cosa fa con `prefers-reduced-motion`** (#153).
7. **Dove stanno le cose**: componenti generici in `components/UI/`, con logica in
   `components/features/`, meccanica senza testo in `lib/`; grafici solo Recharts; icone
   Lucide outline e `lib/seichi-icons.tsx`; in Zustand (`store/useUIStore.ts`) solo stato
   UI, mai i dati del database.

### Lavoro

1. **Una dipendenza si aggiunge quando serve, non quando è comoda**: ognuna è codice altrui
   da tenere allineato e un avviso di sicurezza in più.
2. **Le migration le rilascia Jomar** con `npx supabase db push --remote`, mai dal SQL Editor
   né dall'integrazione GitHub; la PR dice in che ordine rispetto al deploy (`rilascio.md`).
3. **Fasi grandi: prima il progetto** (e il mockup su Claude Design quando c'è
   interfaccia), poi il codice; una PR per ogni pezzo che sia un prodotto finito da solo.

## Glossario — una parola, un significato

La confusione fra due numeri con lo stesso nome è il difetto più ricorrente del progetto:
usa queste parole così nell'interfaccia, nei dizionari e nei commenti. Quelle dei viaggi
(Posizione, La tua parte, Puoi ancora spendere, Limite) stanno in `viaggi.md`.

| parola | significa | dove si calcola |
|---|---|---|
| **Flusso** | entrate − spese − abbonamenti del periodo. Non contiene trasferimenti, risparmi, investimenti né disinvestimenti | `flussoDaTotali()`, `totaliDaRighe()` |
| **Uscite** | spese + abbonamenti. **Spese** sono solo le `spesa`. Mai «spese totali» | `usciteDaTotali()` |
| **Spese variabili** | ciò su cui vale il budget globale: le `spesa`, non gli abbonamenti | budget |
| **Uscite fisse** | abbonamenti del mese, registrati e ancora da generare dalle ricorrenti | `getBudgetOverview()` |
| **Disponibile** | entrate del mese − uscite fisse previste. Mai «stipendio»: l'app non sa quale entrata lo sia | `disponibileDaTotali()` |
| **Saldo · N conti attivi** | somma dei saldi dei conti non archiviati; importo neutro, mai colorato. Mai «Saldo totale» | vista `account_balances` |
| **Giacenza** | dove sta il denaro (pagina Conti) | `account_balances` |
| **Capitale versato** | acquisti − vendite (pagina Investimenti). Seichi non ha quotazioni: mai «valore» | `riepilogoInvestimenti()` |
| **Effettivo** | ciò che si è mosso in una categoria nel mese di un piano, su tutti i conti, accanto al **Previsto**. Le stesse cifre di Analisi | `sideActual()` |
| **Obiettivo** | una categoria `risparmio` con un traguardo; un **conto** è un luogo. Non coincidono | `getGoals()` |
| **Conto guardato** | il conto che la pagina mostra: l'URL è un'istruzione, il cookie una memoria | `getSelectedAccount()` |
| **Conto collegato** | il conto di un viaggio, gestito da Seichi (`accounts.trip_id`): il suo saldo è la mia posizione. Non è un conto da scegliere né da contare | `save_trip()`, `isOwnAccount()` |
| **Lapide** | riga di `budgets` con `amount` NULL: da quel periodo, nessun budget | `set_budget()` |
| **Lotto** | una riga di `imports`; eliminarla annulla l'import | `undoImport()` |

## Lezioni di metodo

Ciascuna è costata almeno un difetto arrivato in produzione o una giornata persa.

1. **Prova una difesa disattivandola.** Se sul codice di prima il controllo non diventa
   rosso, non ha dimostrato niente.
2. **Diagnostica ogni esito prima di crederci, rosso o verde.** Più della metà dei KO erano
   della verifica, e alcuni verdi non avevano guardato (`every` su un array vuoto).
3. **Cerca una correzione in tutti i chiamanti.** La «migrazione a campione», una regola
   applicata a un punto e non al suo gemello, è il difetto più ripetuto qui.
4. **Un DEFAULT è un'affermazione sul mondo**: dove una colonna distingue «scelto» da «non
   ancora scelto», è NULL.
5. **Quando cambia un numero o aggiungi un elemento, rileggi le parole accanto**:
   un'etichetta può diventare falsa senza essere toccata.
6. **Un'etichetta si sceglie insieme alla frase che la conterrà**, e si verifica in
   italiano, dove articoli e accordi fanno vedere il difetto.
7. **Un'invariante fra due tabelle si difende da entrambi i lati.** E una fonte in più per
   un dato (un cookie accanto all'URL) riapre ogni domanda già risolta sull'altra.
8. **Due cause diverse, due messaggi diversi**, o si manda a controllare la cosa sana.
9. **Build verde non è app funzionante**: `tsc`, lint e build non vedono una funzione
   passata a un client component, un export non async da `"use server"`, le classi non
   generate, i testi falsi, i numeri sbagliati. Guarda l'app.
10. **Ciò che dipende dal dispositivo si prova sul dispositivo**, dalla LAN o dal deploy
    HTTPS: contesto sicuro, stampa, splash e cookie di iOS, movimento ridotto. Su una PWA
    installata, prima di incolpare il codice reinstalla: può essere la cache.
11. **Un controllo che legge numeri formattati confronta l'intervallo** degli arrotondamenti
    possibili, non il valore esatto.

## Cosa resta da fare

Lo dice la board del progetto su GitHub, tranne due cose:

- la chat del coach (24c, #74) è ultima di proposito: non proporla prima;
- Viaggi (#303) si riprende da `docs/progetti/viaggi/README.md`.

## Come si aggiorna questa memoria

- **La storia** va in un file nuovo di `docs/storia/`, con la sua riga nell'indice. Mai qui.
- **Una skill che chiede `GLOSSARY.md` o `docs/adr/`** trova i termini nel Glossario qui sopra e
  le decisioni in `docs/storia/`, e scrive lì: un secondo posto divergerebbe.
- **Una regola nuova** va nel file di `.claude/rules/` della sua area, nella forma
  «imperativo. Perché: …». Qui solo se serve prima di aprire un file dell'area.
- **Ogni regola sta in un posto solo**, gli altri rimandano: due copie divergono.
- **Niente date né stati** («da fare», «non ancora»): invecchiano senza far rumore.
- **⚠️ solo dove sbagliare perde dati o apre un buco di sicurezza.**
- **Le misure**: questo file sotto le 200 righe, ogni regola sotto i ~10.000 caratteri. Il
  frontmatter `paths:` deve essere YAML valido, o la regola si carica sempre.
