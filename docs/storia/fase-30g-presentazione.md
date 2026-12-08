# Fase 30g — Dove l'app si presenta (#247)

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Cosa (2026-12-08)

La sesta schermata della Fase 30 (#225) passata alla v2: la famiglia di pagine
dove l'app si presenta. Le fonti: `docs/design/schede/presentazione.md`, il
canvas «Seichi · Dove l'app si presenta (Fase 30)» e `docs/design/zen-glass-v2.md`.
Nessuna migration.

- **Il marchio diventa l'ensō** (D7): `lib/enso.ts` tiene il disegno (un solo
  tracciato, riempito, che regge a 24 come a 72), `components/UI/Enso.tsx` lo
  disegna nell'inchiostro. Lo usano il benvenuto, l'intestazione di ogni
  pagina, lo sblocco, lo splash dell'avvio (`BootSplash`) e la barra laterale;
  l'icona della PWA (`app/icon.tsx`, `apple-icon.tsx`, `lib/pwa-icon.tsx`) lo
  disegna sulla carta, e gli script (`generate-pwa-icons.mjs`,
  `generate-pwa-splash.mjs`) ne tengono una copia: sono Node puro e non
  possono importare dal sorgente, lo stesso compromesso di prima con il
  germoglio. Le PNG in `public/` e `public/splash/` sono rigenerate.
- **La cornice** (`AuthShell`): la carta con i due aloni, una colonna da 20 di
  margine sul telefono, da `lg:` una colonna centrata da 400 (760 per le
  categorie). Il benvenuto, l'accesso, la registrazione, il recupero, la
  reimpostazione, gli esiti e l'onboarding la usano tutti, e non c'è più il
  pannello del marchio a sinistra.
- **Accesso e registrazione**: una sola pagina `/sign` con un solo modulo
  montato alla volta (non due nascosti: i campi avrebbero lo stesso nome e i
  collaudi cercherebbero il primo), campi `Field` con l'etichetta sopra e
  non nel segnaposto, la password con l'occhio, i cinque requisiti con la
  spunta (`PasswordRequirements`), il consenso con `Checkbox`, e «oppure» con
  i due bottoni secondari con i loghi veri di Google e Facebook, a piena
  larghezza. L'errore delle credenziali dice «Email o password non corrette.».
- **«Controlla la tua email»**: la frase con l'indirizzo, e «Non è
  arrivata?» con due righe: «Invia di nuovo il link» e «Usa un altro
  indirizzo», che torna al modulo con i campi già scritti.
- **Recupero e reimpostazione**: «Torna all'accesso» al posto di «Torna al
  login»; un link scaduto dice «Il link è scaduto o non è valido.» e porta
  a chiederne un altro (`expired` nel risultato dell'action).
- **Onboarding**: l'avanzamento a tre segmenti (`OnboardingProgress`, il
  passo attuale e i fatti pieni nell'inchiostro, non più il verde), l'inizio
  che dice cosa verrà preparato (lingua e valuta, le categorie, «Conto
  principale») in tre righe che non si toccano, lingua a chip e valuta a
  righe da scegliere, le categorie in cinque gruppi di pietra con il bottone
  fisso «Entra in Seichi · N categorie» (spento e con la sua frase a zero).
- **Lo sblocco con PIN**: l'ensō da 72, il titolo, sei punti, il tastierino
  senza lettere sotto le cifre, «Hai dimenticato il PIN?» sempre visibile
  (prima solo dopo tre errori) e in due passi come prima: la domanda rivela il
  comando vero, «Esci e accedi di nuovo». Il PIN sbagliato dice «PIN non
  corretto» e «Riprova.» e svuota i punti, con l'anello aka.
- **Gli aloni respirano solo qui** (D8) e si fermano con
  `prefers-reduced-motion`, dichiarato accanto alla definizione in
  `globals.css`. Verificato nel browser: movimento normale `zg-breathe`,
  ridotto `animation: none` e opacità 0,74, su tutti gli aloni della pagina.

### Il server rifiuta zero categorie

`saveCategories()` ritorna `onboarding.category.needOne` quando, dopo il filtro
sulle chiavi note, non resta niente. Il bottone spento non basta: la action si
raggiunge con una POST, e il cancello dell'onboarding
(`app/(onboarding)/layout.tsx`) conta le categorie per decidere se è finito.
Si conta dopo il filtro, perché una lista di chiavi inventate vale zero.

### Il nuovo invio del link, e perché senza tetto

La scheda lo vuole con un posto di `consumeRateLimit()`. Non si può fare in
modo pulito, e non si è improvvisato:

- `consume_rate_limit()` calcola chi consuma da `auth.uid()`, e il nuovo invio
  parte da chi ha appena firmato **senza sessione** (la conferma email non è
  ancora arrivata): l'utente non c'è.
- Per dargli un posto servirebbe una funzione chiamabile da `anon`, e
  `CLAUDE.md` (regola 2) ammette un solo grant ad `anon`, `daily_job_health()`.
  Una chiave per indirizzo o per IP, scritta da `anon` in `rate_events`,
  sarebbe anche un modo per riempire la tabella dall'esterno.

Quindi `resendSignupLink()` (`app/(auth)/sign/action.ts`) non ha tetto in
proprio; si appoggia a quello di Supabase Auth (un invio ogni 60 secondi per
indirizzo, e il tetto orario del progetto), e il bottone resta spento per 60
secondi con il conto alla rovescia. La risposta non distingue un indirizzo
registrato da uno no (come il recupero della password: non è un oracolo di
enumerazione), e dice un guasto solo se la rete manca.

**Decisione per Jomar**: se un tetto proprio serve davvero (prima di aprire le
registrazioni, #40, quando l'SMTP è un costo), è una funzione che accetta un
indirizzo e non un utente, e un grant ad `anon` dichiarato nella migration. Non
è nel perimetro della 30g.

Residuo noto: chiesto di nuovo prima dei 60 secondi, l'app può dire «Link
inviato di nuovo» mentre Supabase lo rifiuta in silenzio (la risposta
nasconde lo stato per non fare da oracolo). Il bottone spento per un minuto lo
rende raro; non si corregge senza rendere distinguibile ciò che si è deciso
di non distinguere.

### Scostamenti dalla scheda

- **Il consenso**: «Termini di servizio» e «informativa sulla privacy» sono
  sottolineati e non sono link. Le pagine legali non esistono (#135, §9 della
  scheda): un link a una 404 è peggio di una sottolineatura.
- **Le descrizioni delle categorie** («Spesa e supermercato») vengono dal
  dizionario, non dal canvas: sono il testo vero dell'app in due lingue.
- **Le righe della valuta** hanno il divisore a piena larghezza, non
  rientrato: non c'è un'icona da cui rientrare.
- **Gli aloni** sono più grandi di quelli di prima (560 sul telefono, 980 da
  `lg:`, sfocati) perché le tavole li mostrano ampi e sfumati; il disegno
  esatto è in `globals.css`.
- **`--paper` e `bottom-fade`**: `--background` è un gradiente, e il bottone
  fisso delle categorie ha bisogno di dissolvere la lista in un colore pieno.
  Un token nuovo per questo, con i due valori del canvas.
- **«Hai dimenticato il PIN?»** è sempre visibile, come chiede la scheda; il
  commento di `AppLockScreen` che lo voleva dopo tre errori («un comando sempre
  visibile e per lo più inerte insegna a ignorarlo») è tolto: qui il comando
  resta una domanda, e il gesto che costa ha ancora i suoi due passi.
- **Pezzi nuovi**, giustificati dalla v2: `AuthShell` (la cornice, più
  `AuthHeading` e `Spacer`), `AuthStatus` (le pagine di esito, tre le usano),
  `PromptLink` («domanda + azione sottolineata»), `PasswordRequirements`,
  `OAuthButtons`, `OnboardingProgress` e `Enso`. `BrandHeader` e `SignTab`
  sono eliminati. Non si sono toccati `StatusScreen`, `SubmitButton`,
  `PasswordInput` e `PasswordStrength`, che servono ancora a Impostazioni
  (#246).

### Cosa ha mostrato il collaudo

Nell'app vera (build di produzione, telefono con tocco e finestra da 1440,
chiaro e scuro, prima su master e dopo) sono usciti due difetti dei miei:

- **Gli aloni spostavano la pagina.** La cornice aveva `overflow-hidden`, che
  ritaglia ma resta scorrevole da programma: il fuoco su un campo faceva
  `scrollIntoView` e la pagina andava 19 pixel a destra, verso l'alone. Con
  `overflow-clip` la cornice ritaglia e basta. Lo sblocco ha lo stesso
  rischio e ha lo scorrimento su un livello a parte.
- **La casella del consenso non era un bersaglio.** L'input nascosto con
  `sr-only` finiva da 1 pixel in un angolo della riga, e un tocco (o un
  collaudo che lo cerca) trovava la riga, non lui. Ora è trasparente sopra il
  cerchio, e resta un input vero. Vale per ogni `Checkbox`.

### Cosa non è stato provato

- **Il telefono vero e la PWA reinstallata**: l'icona nuova, lo splash, il
  Face ID e il tastierino con il dito restano a Jomar (lezione 10).
- **«Controlla la tua email» e il nuovo invio**: la conferma email è spenta
  in produzione (#40), quindi la registrazione entra subito e quella schermata
  non compare. Il codice è provato da `tsc` e dalla lettura, non nel browser.
- **La reimpostazione con il link scaduto**: serve un link vero.
- **L'end-to-end**: Docker era spento, la suite gira in CI. Aggiornati
  `onboarding.spec.ts` (il bottone `Entra in Seichi · N categorie`, «Inizia»
  che ora è un link, e il bottone spento a zero scelte) e `blocco.spec.ts`
  (le frasi nuove).

### Il push su master, e la code review dopo

I primi sei commit di questa fase sono arrivati su `master` alle 13:58 UTC
del 2026-12-08, con un merge «Merge branch 'master' … into
247-presentazione», e Vercel li ha pubblicati prima di ogni revisione, con
la CI di `master` rossa (lo scenario dell'onboarding si fermava sulla
casella del consenso, corretta nel commit che era ancora locale). La causa:
il branch era nato con `git checkout -b … origin/master`, che gli dà
`master` come upstream, e un `pull --tags origin master` seguito da un push
(la forma del «Sync» di VS Code, che qui ha `git.confirmSync: false` e
mostra anche i worktree) l'ha mandato lì. Lo stesso era successo alla 30f.
Jomar ha scelto di tenerli e correggere avanti con una PR. Un branch di
lavoro nasce senza upstream (`--no-track`), o col suo.

La code review di tutta la fase ha trovato un difetto vero, corretto:

- **Il nuovo invio rifiutava ogni indirizzo con una «s».** L'espressione di
  `resendSignupLink` aveva perso le barre copiandola da
  `requestPasswordReset`: `[^s@]` escludeva la lettera s e il punto era un
  carattere qualunque. Controprova: la vecchia rifiuta «sara@gmail.com», la
  nuova lo accetta e rifiuta «a@bcd».

E quattro ritocchi: la riga dice «Invio…» mentre invia e «Link inviato di
nuovo» solo durante l'attesa; la sfumatura della barra delle categorie lascia
passare il tocco alle righe sotto, e la lista si allunga quando compare
l'errore; «Hai dimenticato il PIN?» porta il fuoco sul secondo passo; il
commento del layout dell'onboarding non dice più che si finisce a zero
categorie. Lasciati: la colonna senza limite fra 640 e 1023 (sotto `lg:` è
l'app del telefono, e `md:` non si usa) e il tetto del nuovo invio, che resta
una decisione di Jomar (sopra).

### Gli schermi molto grandi, dopo gli scatti di Jomar

Su un 3440×1328 la colonna da 400 era un francobollo al centro e i lati
vuoti, con i due aloni ridotti a macchie negli angoli. Il pannello del
marchio, tolto dal mockup, non torna: sui computer comuni rifarebbe la
pagina divisa che Jomar aveva scartato. Al suo posto, solo sopra i 1920:

- **la colonna cresce** con `zoom` (`.auth-scale`): 1,2 da 1920×1000, 1,35
  da 2560×1200; le misure del mockup, moltiplicate. Con l'altezza come
  condizione, o una pagina lunga scorrerebbe di più proprio sugli schermi
  grandi;
- **gli aloni si misurano sullo schermo** (`vmax`) e arrivano verso la
  colonna;
- **la filigrana dell'ensō** (`.auth-watermark`), da 2200: il marchio
  grande, fermo, tagliato dal bordo destro, al 2,2% sul chiaro e al 3,2% sullo
  scuro (al 4,5% del primo giro si leggeva come un disegno).

Visti a 1440 (invariato), 1920, 2560 e 3440, nei due temi, con l'onboarding
fatto per intero a 3440 da un account usa e getta, poi eliminato: niente
scorrimento orizzontale, il bottone fisso delle categorie largo quanto la
colonna.

### Cosa tocca anche altri

- `PinPad` è di tutti e due: lo sblocco e la procedura di Impostazioni → Blocco
  (`AppLockSettings`). Il tastierino nuovo si vede anche lì; `appLock.wrongPin`
  resta com'era per quella procedura, e per lo sblocco c'è `appLock.tryAgain`.
- `Checkbox` (la casella sopra il cerchio) è usata anche fuori da qui.
- I dizionari: `auth`, `onboarding` e parte di `appLock` riscritti in
  `it.ts` e `en.ts`.
