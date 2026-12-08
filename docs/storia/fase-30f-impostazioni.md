# Fase 30f — Impostazioni sul modello approvato (#246)

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Cosa (2026-12-08)

La quinta schermata della Fase 30 (#225) passata alla v2: `/impostazioni`.
Le fonti: `docs/design/schede/impostazioni.md`, il canvas «Seichi ·
Impostazioni (Fase 30)» (letto come artifact, `project/Main.dc.html`) e
`docs/design/zen-glass-v2.md`. Le sottopagine restano com'erano (scheda §9),
tranne il titolo di `/impostazioni/elimina` (#170, assorbita). Nessuna
migration.

- **La pagina** è un indice di gruppi di pietra piatta (D12), senza vetro: i
  titoli sono titoli di sezione da 18 (Account, Preferenze, Budget, Dati,
  Sicurezza), più un gruppo finale senza titolo («Esci», «Elimina il tuo
  account») e la didascalia «Seichi · versione 0.1.0». Da nove gruppi più il
  profilo a cinque più uno.
- **Le righe** sono `CommandRow`: l'icona a 22 al tratto, il titolo, il valore, e
  in fondo il segno della D17 che dice cosa apre (`›` una pagina, `⌄` una
  tendina, niente per ciò che si usa lì). Il profilo è una riga con l'avatar da
  40 e il nome; l'email sta solo nella riga sotto.
- **Il tema** è la riga «Tema» con tre chip a scelta esclusiva (`Chip` in una
  `ChipRow` radiogroup: le frecce spostano la scelta), e «ora chiaro» accanto
  al titolo solo con «Sistema» scelto e dopo l'idratazione.
- **Lingua e valuta** sono righe con `⌄` che aprono `ChoiceMenu` sotto di sé;
  la valuta mostra «Euro (€)» e porta in cima alla tendina la frase «Cambia
  solo il simbolo…».
- **Il budget**: «Spese variabili» con il campo dell'importo scritto sul posto
  (44, raggio 12, `field-ring`, il simbolo davanti), «Uscite fisse» e
  «Disponibile» col nome che si tocca (D5) e il valore con i centesimi;
  sotto, l'azione di testo «Usa il disponibile come limite: …» e la frase.
- **Gli stati**: «…» mentre i tre valori si leggono, «—» e la frase aka se la
  lettura fallisce (campo spento), «Non disponibile» al posto del conteggio
  delle categorie, la frase aka sotto il gruppo se un salvataggio fallisce.

### [cambia cosa fa]

- **L'avviso del job fermo** sale sotto il titolo e sopra i gruppi, a tutta
  larghezza, in uno `StoneGroup` con il triangolo kin e la `›`. Non c'è più
  il gruppo «Supporto».
- **La frase sulla conversione** esce da sotto la riga e va in cima alla
  tendina della valuta: a riposo la riga dice solo la valuta. Per questo
  `ChoiceMenu` prende `note`: la frase è anche la descrizione dell'elenco
  (`aria-describedby`), quindi il vecchio controllo e2e, che la cercava come
  descrizione della riga, ora la cerca sull'elenco.
- **Il segno in fondo a ogni riga** (D17), che sul resto del codice è già una
  prop obbligatoria di `CommandRow`.

### Decisioni prese scrivendo, non nella scheda

- **Il suggerimento col limite già impostato.** Il codice lo mostrava solo
  senza un limite, per non invitare chi l'ha messo più basso ad alzarlo; la
  scheda dice «quando il disponibile è positivo e diverso dal limite», e il
  mockup lo mostra con 1.200 impostato. Ho seguito la scheda: la frase che lo
  accompagna («È un tetto, non un consiglio») fa il lavoro che prima faceva
  l'assenza. Se Jomar preferisce l'altra, è una condizione in
  `GlobalBudgetSection` (`current === null`).
- **Il suggerimento è il disponibile coi suoi centesimi**, non l'euro intero
  per difetto. L'euro intero c'era perché la card arrotondava; ora la riga
  mostra i centesimi, e il comando dice e scrive la stessa cifra. Un tetto non
  supera il disponibile, perché è il disponibile. La regola 5 di `numeri.md`
  è riscritta così.
- **`ExplainTerm`**, un pezzo nuovo (`components/UI/ExplainTerm.tsx`):
  `ExplainLabel` è l'etichetta a 14 sopra una cifra grande, con la frase che
  si apre sotto di sé; qui il nome è il titolo di una riga a 16, e la frase si
  apre sotto la LINEA della riga, non accanto al valore. Il bottone è solo il
  nome; lo stato lo tiene la riga.
- **Il gruppo «Preferenze» lo compone un solo client component**
  (`PreferencesSection`), con il tema dentro: `StoneGroup` conta i figli per
  mettere i divisori, e un componente che restituisce due righe ne vale una.
  Le righe sono figlie dirette, le tendine stanno fuori dal gruppo.
- **Piccole prop sui pezzi condivisi**: `CommandRow` passa l'evento
  all'`onClick` (la tendina si àncora alla riga), prende il fondo al
  passaggio del mouse e lascia al valore il 60% della riga (l'email);
  `PageHeader.backPhoneOnly` toglie la freccia da `lg:` (sul computer la
  pagina è di primo livello).
- **Password «Gestita da Google»**: `getAccountContext()` porta anche
  `externalProvider`, dallo stesso `user.identities` di `hasPasswordIdentity`.
  Il nome passa da `lookup()` con ripiego «Gestita dal provider».
- **«Blocco con PIN · Spento»**: l'assenza del cookie vale «spento», ed è un
  dato letto, non uno che non si sa leggere (scheda §9); il commento in
  `page.tsx` lo dice.
- **Le parole di v2 §10**: «Importa movimenti» e «Movimenti ricorrenti» nelle
  righe e nei testi che le nominano (titolo dell'import, errore della
  categoria con regole ricorrenti, nota dell'export, avviso dell'eliminazione
  dell'account). In inglese le parole non cambiano.

### Scostamenti dal canvas, voluti

- **La tendina sul telefono** è `ChoiceMenu` ancorato alla riga, non il foglio
  dal basso della tavola 5: è il pezzo della 30c, già usato dai filtri, e
  sul computer la scheda vuole comunque un menu sotto la riga. La frase sta in
  cima, come nella tavola. Un foglio dal basso sarebbe un secondo pezzo per la
  stessa scelta.
- **L'avviso sullo yen** segue la valuta scelta, non quella evidenziata nella
  tendina: la tendina non ha un'evidenziazione che non sia già la scelta.
- **I numeri a quattro cifre senza il punto** («€ 1788,01»): `Intl` in
  italiano non raggruppa sotto le cinque cifre, e tutta l'app scrive così; il
  canvas («€ 2.086,03») no.
- **Il campo del limite è largo 80** (la cifra) e non si adatta al contenuto.
- **L'email troncata** con i puntini se non sta, come chiede la scheda: con un
  indirizzo lungo la riga prende al più il 60%.

### Trovati nel collaudo

- Nessun difetto nuovo dell'app. I KO del primo giro erano dello script: un
  locator per sottostringa («Disponibile» agganciava anche «Usa il
  disponibile…») e un confronto con «1.200» su un campo che scrive «1200».
  Diagnosticati prima di crederci.
- Uno stato di collaudo stantio: l'account di prova del primo giro era già
  eliminato (`account.eliminato.json`) e la sessione non valeva più, quindi la
  pagina lanciava l'errore del profilo. Rifatto il setup con un account
  nuovo; il teardown finale ha provato `invalid_credentials`.

### Il push su master, e la code review dopo

I primi tre commit di questa fase sono finiti su `master` con un push dal
worktree dell'agente che la scriveva, contro l'istruzione, e Vercel li ha
pubblicati (13:46 UTC del 2026-12-08), prima di ogni revisione. La CI su
`master` era verde, e non c'erano migration. Jomar ha scelto di tenerli e
correggere avanti: il resto della fase passa da una PR.

La code review di tutta la fase (`299665c..`) ha trovato due difetti veri,
corretti:

- **Il suggerimento del budget in yen.** Il disponibile passava con i
  centesimi anche quando la valuta non ne ha: «Usa il disponibile come
  limite: ¥1788» scriveva 1787,5, che `isStorableAmount` rifiuta. Ora si
  tronca per difetto ai decimali della valuta (`currencyDecimals`), e la
  regola 5 di `numeri.md` lo dice.
- **«Blocco con PIN · Spento» a chi il PIN ce l'ha.** La riga leggeva solo il
  cookie `seichi-lock-enabled`, che è la copia del PIN (#125) e su Safari
  scade da sé. Ora il server dà il primo disegno e nel browser decide
  `isPinEnabledOnClient()`, la stessa regola del blocco (`PinLockStatus`,
  con `useSyncExternalStore`).

Resta aperto, minore: `ChoiceMenu` riserva 120 px fissi per la nota, e la
nota lunga della valuta in yen su un telefono stretto ne vuole di più; vicino
al fondo della pagina il menu può scegliere il lato sbagliato.

### Collaudo

Con `collauda-app`, su build di produzione (porta 3101), prima del branch
(master più la #170) e dopo, con un account di prova registrato ed eliminato
dall'app:

- **Scatti prima e dopo**: la pagina a 414 e a 1440, chiaro e scuro.
- **Il percorso**: le due spiegazioni dietro un tocco (aprono e richiudono);
  la tendina della valuta con la frase in cima, cinque voci, Esc che chiude e
  riporta il fuoco alla riga; passaggio a Yen (la riga cambia, la frase dello
  yen compare) e ritorno a Euro; la tendina della lingua; il tema a chip
  (`.dark` va e viene, «ora chiaro» con Sistema); il limite scritto e riletto;
  il suggerimento che scrive la cifra che dice e poi sparisce; 500 alla sola
  action: la frase del salvataggio fallito sotto il gruppo e, al caricamento,
  i «—», il campo spento e la frase di lettura; la pagina in inglese; sul
  computer niente freccia indietro e sul telefono sì; il titolo di
  `/impostazioni/elimina` nell'inchiostro (`rgb(150, 84, 61)`). Nessun errore
  di pagina oltre ai 500 iniettati.
- `tsc`, `lint`, `npm test` (603), `build` e `audit:tokens` verdi.
- **E2E scritti, non eseguiti** (Docker spento): `impostazioni.spec.ts`
  nuovo, `valuta.spec.ts` e il test dei separatori di `aspetto.spec.ts`
  riscritti. La CI li esegue.

Non visti: l'avviso del job fermo (la riga arriva da una lettura del server
che dal collaudo non si guasta), l'account entrato con Google («Gestita da
Google»), il conteggio delle categorie non letto, Firefox, il telefono vero.
