# Scheda — Dove l'app si presenta

> Fase 30 (#225), passo 3, aggiunta dopo le cinque schermate chiave. Si
> incolla in Claude Design **dopo** `docs/design/zen-glass-v2.md`, che ha la
> precedenza su tutto ciò che qui non è detto. I rimandi «v2 §n» e «Dn»
> puntano a quel file; per i pezzi comuni (campi, bottoni, chip, righe) il
> riferimento visivo sono i canvas approvati di home, Movimenti, Conti e
> Impostazioni.
> Il contenuto descritto è quello dell'app di oggi (2026-12-01); le differenze
> volute sono segnate **[cambia]**, e quelle che cambiano cosa fa l'app, non
> solo come appare, **[cambia cosa fa]**: si confermano guardando il mockup.
>
> Copre una famiglia di pagine con una forma sola:
> - **benvenuto** (`/welcome`);
> - **accesso** e **registrazione** (`/sign`), con la conferma «controlla la
>   tua email»;
> - **recupero** e **reimpostazione della password**, **email confermata**,
>   errore del link (`/recupera-password`, `/reimposta-password`,
>   `/email-confermata`, `/callback`);
> - **onboarding**: inizio, lingua e valuta, categorie (`/start`,
>   `/preference`, `/category`);
> - **sblocco con PIN** (la schermata che copre l'app).
>
> Restano fuori offline e splash (§9).
>
> **Mockup approvato da Jomar il 2026-12-03** (canvas «Seichi · Dove l'app si
> presenta (Fase 30)», 13 tavole), compresi i due [cambia cosa fa] nati
> guardandolo: in «Controlla la tua email» si chiede di nuovo il link e si
> corregge l'indirizzo, e l'inizio dell'onboarding dice cosa verrà preparato,
> conto compreso. Le due scelte che valgono per tutta l'app sono nella v2
> (D18, D19).
> **Fatta nella 30g (#247)**: ogni **[cambia]** e **[cambia cosa fa]** è fatto,
> con queste eccezioni dette: il nuovo invio del link **non** consuma un posto
> di `consumeRateLimit()` (chi non ha confermato non ha una sessione, e un
> tetto per indirizzo vorrebbe un grant ad `anon`: decisione per Jomar), e i
> link del consenso sono sottolineati ma non link (#135). Gli scostamenti sono
> in `docs/storia/fase-30g-presentazione.md`.

---

## 1. A cosa servono

Sono le pagine che una persona vede prima di avere un numero da guardare:
la prima volta, quando rientra, quando sblocca. Hanno un compito solo
ciascuna (entrare, scegliere, sbloccare) e si attraversano in pochi secondi.

Sono anche le pagine dove la ricognizione ha trovato più «effetto generato»:
il marchio dentro un quadrato di vetro, i titoli enormi, le etichette in
maiuscolo spaziato, il pannello del marchio a sinistra sul computer, le frasi
con il trattino lungo («con calma e intenzione»). La v2 concede qui una cosa
sola che il resto dell'app non ha, gli **aloni che respirano** (D8); tutto il
resto è il linguaggio dell'app, applicato a un modulo.

## 2. La forma comune

Ogni pagina della famiglia è fatta così, dall'alto in basso:

1. **Il fondo**: la carta, con i **due aloni** di oggi (salvia in alto a
   destra, oro in basso a sinistra), più grandi e più sfumati, che respirano
   lentamente. Con `prefers-reduced-motion` stanno fermi (#153). Sono l'unico
   colore decorativo dell'app, e stanno solo qui (D8).
2. **Il marchio**: l'**ensō** (D7) **da solo**, nell'inchiostro principale,
   **senza riquadro**.
   - Un tratto di pennello unico, aperto in alto a destra: spesso dove
     comincia, si assottiglia dove finisce, con la punta che non chiude il
     cerchio. È un disegno, non un cerchio tratteggiato: va fatto una volta,
     come segno di Seichi, e usato ovunque.
   - Due misure: **72** nel benvenuto e nello sblocco (dove il marchio è la
     pagina), **40** nelle pagine con un modulo.
   - **[cambia]** Oggi il marchio è il germoglio (Sprout di Lucide, verde)
     dentro un quadrato di vetro da 96, e nello sblocco un cerchio tratteggiato
     in un quadrato da 64: un'icona dentro un quadratino (v2 §14) e un
     marchio che qualunque app può avere.
3. **Il titolo**: titolo di pagina (28/600), a sinistra nelle pagine con un
   modulo, centrato nel benvenuto e nello sblocco. Una frase breve, che dice
   dove si è («Accedi», «Lingua e valuta»).
   **[cambia]** Oggi sopra il titolo c'è un'etichetta in maiuscolo spaziato
   («BENVENUTO», «PREFERENZE») e il titolo sul computer arriva a 72: esce
   l'etichetta, il titolo torna nella scala (v2 §4).
4. **Una frase**, testo secondario 16/400, quando serve. Mai due.
5. **Il contenuto**: i campi della v2 §8 (alti 52, etichetta sopra da 14),
   chip, righe.
6. **Il bottone principale**, pieno, in fondo (v2 §8: uno per pagina), e
   sotto, quando c'è, **un'azione di testo** per l'altra strada («Hai già un
   account? Accedi»).
   **[cambia]** Oggi «Accedi», «Registrati» e «Riprova» sono nel verde
   midori, e «Password dimenticata?» è blu e spaziata: un comando non è
   colorato (v2 §6). Diventano inchiostro principale, sottolineati.

**Sul telefono** il contenuto sta in una colonna con il margine di pagina
(20). Il bottone principale sta in fondo allo schermo, sopra la zona sicura,
**solo dove è l'unico comando** (benvenuto, onboarding); in accesso e
registrazione segue i campi, perché sotto ha «oppure» e i servizi, che
staccati dal modulo non si leggerebbero come alternativa (v2 D18).

**Sul computer** la stessa colonna, **larga 400, centrata nella finestra**,
con gli aloni che riempiono il resto.
**[cambia]** Oggi accesso e onboarding dividono lo schermo in due: a sinistra
un pannello con il marchio e uno slogan (2/5), a destra il modulo dentro una
card di vetro (3/5). Il pannello ripete ciò che il benvenuto ha già detto, e
la card aggiunge una superficie a una pagina che ha una cosa sola da fare.
v2 §2: il computer aggiunge colonne quando c'è da riempirle, e qui non c'è.

## 3. Le pagine

### Benvenuto

Centrato, la pagina del marchio:

- l'ensō da 72;
- **«Seichi»** a 40/44 600 (la misura protagonista: qui il protagonista è il
  nome);
- sotto, in testo secondario 14: **«整地 · ordine finanziario»**.
  **[cambia]** Oggi è maiuscolo spaziato da 12. Gli ideogrammi restano al
  font giapponese del sistema (v2 §4);
- a 32 di distanza, una frase sola, 18/400, nel testo principale:
  **«Prepara il terreno prima di costruire.»**
  **[cambia]** Oggi seguono, in grigio, «Metti in ordine le tue finanze — con
  calma e intenzione.»: il trattino lungo e la coppia di astratti sono il
  tono generato (v2 §11). Il significato di 整地 basta.

In fondo: il bottone principale **«Crea il tuo account»** e sotto l'azione di
testo «Hai già un account? **Accedi**».
**[cambia]** Oggi il bottone ha la freccia «→»: un bottone dice già che si va
avanti.

### Accesso

- L'ensō da 40, il titolo **«Accedi»**.
  **[cambia]** Oggi sul telefono ripete il marchio grande del benvenuto con
  nome e motto, e sul computer «BENTORNATO» e «Accedi al tuo spazio.».
- Se si arriva dal cambio password, sopra i campi un gruppo di pietra piatta
  con la frase «Password aggiornata. Accedi con quella nuova.» e una spunta al
  tratto. **[cambia]** Oggi ha il trattino lungo.
- I campi **Email** e **Password**, con l'etichetta sopra.
  **[cambia]** Oggi l'etichetta è il segnaposto, con un'icona dentro il campo:
  scrivendo l'etichetta sparisce, e l'icona ripete la parola (v2 §8).
- Sotto la password, a destra, l'azione di testo «Password dimenticata?» (14).
- Il bottone principale **«Accedi»**.
- Una riga sottile con «oppure» al centro (12, testo secondario), poi **due
  bottoni secondari a tutta larghezza**, uno sotto l'altro: «Continua con
  Google» e «Continua con Facebook», ciascuno con il logo del servizio nei
  suoi colori (l'unica eccezione al colore, perché è il loro marchio).
  **[cambia]** Oggi sono affiancati e dicono solo «Google» e «Facebook».
- In fondo: «Non hai un account? **Registrati**».
- L'errore sta sotto i campi, nell'inchiostro aka: «Email o password non
  corrette.» **[cambia]** Oggi «Credenziali di login errate»: due parole
  tecniche, una inglese.

### Registrazione

Come l'accesso, con il titolo **«Crea il tuo account»** e i campi **Nome**,
**Cognome**, **Email**, **Password**, **Conferma password**.

- Sotto la password, i **requisiti** come elenco di testo secondario da 14:
  un cerchio vuoto davanti a ciascuno, che diventa una spunta
  nell'inchiostro principale quando il requisito è soddisfatto.
  **[cambia]** Niente verde: «soddisfatto» non è un'entrata, e il colore dei
  tipi non si presta a uno stato (v2 §6).
- Il consenso: una casella **tonda** da 24 (bersaglio 44, v2 D19) e la frase «Accetto i
  Termini di servizio e l'informativa sulla privacy di Seichi.», con i due
  link sottolineati nell'inchiostro principale.
- Il bottone principale **«Crea account»**, poi «oppure» e i due bottoni dei
  servizi, poi «Hai già un account? **Accedi**».

**Controlla la tua email** (dopo la registrazione): l'ensō da 40, il titolo
«Controlla la tua email», la frase «Abbiamo inviato un link di verifica a
**luca.bianchi@esempio.it**. Aprilo per attivare l'account.»
**[cambia]** Oggi l'icona della busta verde sta in un quadratino tinto.

- Il titolo di sezione **«Non è arrivata?»** e un gruppo di pietra piatta con
  due righe di comando (v2 §8):
  - **«Invia di nuovo il link»**, che agisce sul posto, quindi senza segno in
    fondo (D17). Dopo l'invio la riga si spegne e dice «Link inviato di
    nuovo», con il tempo che manca in testo secondario («tra 58 s»);
  - **«Usa un altro indirizzo»**, con la «›»: torna alla registrazione con i
    campi già scritti.
- Sotto il gruppo, in testo secondario: «A volte il primo messaggio finisce
  nella posta indesiderata.»; dopo un nuovo invio: «Ne puoi chiedere un altro
  fra un minuto. Guarda anche nella posta indesiderata.»
- In fondo, l'azione di testo «L'hai già confermato? **Accedi**». Nessun
  bottone principale.
- **[cambia cosa fa]** Oggi chi non riceve l'email, o ha sbagliato
  l'indirizzo, non ha strade: deve registrarsi da capo o scrivere a qualcuno.
  Il nuovo invio passa dal nuovo invio di Supabase Auth e consuma un posto di
  un tetto con `consumeRateLimit()` (CLAUDE.md, «Dati, sicurezza, server»,
  regola 11): ogni invio è un'email, e tocca il debito SMTP della #40.
  *Non fatto nella 30g: nessuna sessione e nessun grant ad `anon`, il
  perché è nella storia.*

### Recupero e reimpostazione della password

- **Recupera la password**: titolo, la frase «Inserisci la tua email: ti
  mandiamo un link per sceglierne una nuova.», il campo Email, il bottone
  «Invia il link», e l'azione di testo «Torna all'accesso».
  Dopo l'invio: titolo «Controlla la tua email» e «Se l'indirizzo è
  registrato, ti abbiamo mandato il link.» **[cambia]** Oggi «Invia link di
  recupero» e «Torna al login»: una parola inglese dove c'è quella italiana.
- **Reimposta la password**: titolo, i campi Nuova password e Conferma
  password con i requisiti della registrazione, il bottone «Salva la
  password». Link scaduto: la frase aka «Il link è scaduto o non è valido.
  Chiedine un altro.» e l'azione di testo verso il recupero. **[cambia]**
  Oggi la frase ha il trattino lungo.

### Email confermata, link non valido

Una pagina di esito, centrata: l'ensō da 40, il titolo, una frase, un bottone
secondario.

- **Email confermata**: «Se ti è arrivata una conferma anche sul vecchio
  indirizzo, il cambio vale solo dopo aver aperto entrambi i link.», e
  «Torna alle impostazioni».
  **[cambia]** Oggi la frase dice «Se Supabase ha richiesto…»: il nome del
  fornitore non è una parola dell'utente.
- **Conferma non riuscita** e **Accesso non riuscito**: le frasi di oggi, e il
  bottone verso le impostazioni o l'accesso.

### Onboarding

Tre pagine, una per passo, con in cima **l'avanzamento**: tre segmenti da 4 di
altezza e 24 di larghezza, quelli fatti e quello attuale nell'inchiostro
principale, gli altri nel tono spento delle barre; accanto, in didascalia,
«1 di 3».
**[cambia]** Oggi solo il passo attuale è pieno, ed è verde: non si vede
quanti ne sono passati, e il verde dice «entrata».

**1 · Inizio** (`/start`)
- L'ensō da 40, il titolo **«Iniziamo»**.
- La frase: «Due scelte brevi, poi Seichi è pronto. Puoi cambiare tutto più
  tardi.»
  **[cambia]** Oggi «Iniziamo con calma.» e «Tre passi brevi per preparare il
  tuo spazio finanziario. Nessuna fretta — puoi cambiare tutto più tardi.»:
  i passi da fare sono due (il primo è questo), e la calma si mostra, non si
  dichiara.
- Il titolo di sezione **«Cosa prepariamo»** e un gruppo di pietra piatta con
  tre righe da leggere, senza segno in fondo (non si toccano): l'icona a 22
  nel testo secondario, il titolo 16/500, sotto la frase 14:
  - **Lingua e valuta**: «Il simbolo e i decimali di ogni importo»;
  - **Categorie**: «Quelle che userai, fra 25 proposte»;
  - **Un primo conto**: «"Conto principale", da rinominare in Conti».
- **[cambia cosa fa]** Il conto lo crea già l'onboarding
  (`ensureFirstAccount()` in `app/(onboarding)/actions.ts`), ma oggi non lo
  dice: chi entra trova un conto che non ha scelto. Il nome nella riga è
  quello del dizionario (`onboarding.firstAccountName`), mai scritto a mano.
- Il bottone principale **«Inizia»**.

**2 · Lingua e valuta** (`/preference`)
- Il titolo **«Lingua e valuta»**, nessuna frase sotto.
- **Lingua**: due chip, **Italiano** e **English** (scelto quello del
  browser).
- **Valuta**: un gruppo di pietra piatta con le cinque valute come righe da
  scegliere (Euro €, Dollaro $, Sterlina £, Franco CHF, Yen ¥), la spunta
  sulla scelta, come la tendina della valuta in Impostazioni. Sotto il gruppo,
  in testo secondario: «Decide il simbolo e i decimali di tutti gli importi.»
- **[cambia cosa fa]** Oggi lingua e valuta sono due tendine, e la lingua ha
  le bandiere: cinque e due opzioni si vedono tutte senza aprire niente, e una
  bandiera è un paese, non una lingua (l'inglese non è del Regno Unito).
- Il bottone principale **«Continua»**.

**3 · Categorie** (`/category`)
- Il titolo **«Scegli le categorie»**, la frase «Quelle che userai. Puoi
  aggiungerne e toglierne quando vuoi.»
- Cinque gruppi con il **titolo di sezione**, nell'ordine di oggi (Entrate,
  Spese, Risparmi, Investimenti, Abbonamenti), ciascuno un gruppo di pietra piatta con una riga
  per categoria:
  - l'icona a 22, al tratto, nel colore del tipo (D13);
  - il nome (16/500) e sotto la descrizione (14, testo secondario):
    «Alimentari / Spesa e supermercato»;
  - a destra la casella: un cerchio vuoto, o pieno nell'inchiostro principale
    con la spunta.
  **[cambia]** Oggi i titoli dei gruppi sono in maiuscolo spaziato, e ogni
  categoria è una card con l'icona in un quadratino colorato.
- In fondo, **fisso sopra la zona sicura** mentre la lista scorre, il bottone
  principale **«Entra in Seichi · 9 categorie»** (il numero è quante ne sono
  scelte).
  **[cambia]** Oggi «Completa la configurazione», in fondo alla lista: chi ne
  ha scelte tre in cima deve scorrere 25 righe per trovarlo.

### Sblocco con PIN

La schermata che copre l'app quando il PIN è attivo. Centrata:

- l'ensō da 72;
- il titolo **«Bentornato»**, e sotto «Inserisci il PIN per aprire Seichi.»;
  **[cambia]** Oggi «Inserisci il tuo PIN a 6 cifre per aprire Seichi.»: le
  sei cifre le dicono già i sei punti sotto;
- **sei punti** da 12, vuoti con l'anello, pieni nell'inchiostro principale
  man mano che si scrive;
- il **tastierino**: tre colonne di tasti tondi da 72, cifre a 28/400, senza
  superficie (solo un anello sottile), con «Cancella» (l'icona) in basso a
  destra e, se attiva, la biometria in basso a sinistra;
- in fondo, l'azione di testo «Hai dimenticato il PIN?», che porta a «Esci e
  accedi di nuovo».
- **PIN sbagliato**: il titolo diventa «PIN non corretto», i punti si
  svuotano, la frase «Riprova.» nell'inchiostro aka.

## 4. Gli stati

| stato | cosa si vede |
|---|---|
| **invio in corso** | il bottone principale dice cosa sta facendo («Accesso…», «Invio…», «Salvataggio…») ed è spento; il resto resta com'è |
| **errore di un campo** | sotto il campo, la frase aka; l'anello del campo nell'aka (v2 §8: lo stato riscrive l'anello) |
| **errore del server** | sopra il bottone principale, la frase aka del dizionario |
| **nessuna categoria scelta** | il bottone «Entra in Seichi» è spento, e dice «Scegli almeno una categoria» |

## 5. Sul computer (1440 px)

Come §2: la stessa colonna da 400, centrata, con gli aloni più grandi (in
proporzione alla finestra). Nessuna barra laterale: l'app non è ancora
cominciata. Il bottone principale non è fisso in fondo alla finestra ma
segue il contenuto, 32 sotto l'ultimo campo; nella pagina delle categorie le
righe vanno su **due colonne** (i gruppi uno sotto l'altro, le righe di ogni
gruppo in due colonne) e la colonna si allarga a **760**, perché in 400 due
righe affiancate non ci stanno; il bottone resta fisso in fondo, largo 400.

## 6. I dati del mockup

- Persona: Luca Bianchi, luca.bianchi@esempio.it.
- Registrazione: password «Seichi2026» scritta a metà, con quattro requisiti
  soddisfatti su cinque (manca il carattere speciale).
- Onboarding: italiano, euro; categorie scelte: Stipendio, Rimborso,
  Alimentari, Ristoranti, Trasporti, Fondo emergenza, ETF, Streaming,
  Palestra → **9 categorie**. Le altre 16 delle 25 restano vuote.
- Sblocco: tre cifre scritte su sei.

## 7. Le tavole da consegnare

| # | pagina | larghezza | tema |
|---|---|---|---|
| 1 | benvenuto | telefono 414 | chiaro |
| 2 | benvenuto | telefono 414 | scuro (*sumi*, D2) |
| 3 | accesso | telefono 414 | chiaro |
| 4 | registrazione, requisiti a metà | telefono 414 | chiaro |
| 5 | controlla la tua email | telefono 414 | chiaro |
| 13 | controlla la tua email, link inviato di nuovo | telefono 414 | chiaro |
| 6 | onboarding 1 · inizio | telefono 414 | chiaro |
| 7 | onboarding 2 · lingua e valuta | telefono 414 | chiaro |
| 8 | onboarding 3 · categorie, a metà lista | telefono 414 | chiaro |
| 9 | sblocco, tre cifre | telefono 414 | scuro |
| 10 | sblocco, PIN sbagliato | telefono 414 | chiaro |
| 11 | accesso | computer 1440 | chiaro |
| 12 | onboarding 3 · categorie | computer 1440 | scuro |

## 8. Da controllare guardando le tavole

- L'ensō sembra un gesto di pennello, non un cerchio di libreria, e regge a
  40 come a 72, sul chiaro come sullo scuro.
- Gli aloni si sentono senza che si notino: nessuno compete con il titolo.
- Nessuna etichetta in maiuscolo spaziato, nessun comando colorato, nessuna
  icona in un quadratino.
- Ogni pagina ha un solo bottone pieno.
- Accesso, onboarding e sblocco sembrano la stessa app della home, solo con il
  fondo che respira.
- Sul computer la colonna centrata non sembra persa nella finestra.

## 9. Cosa resta fuori

- **Offline** (`~offline`) e **splash**: una frase e il marchio. Prendono
  l'ensō e il fondo di §2; lo splash si genera dalle icone (`scripts/`), che
  cambiano insieme al marchio. Dalla #309 la prima offre «Annota una spesa»
  (`viaggi.md` § 3).
- **L'icona della PWA** (`app/icon.tsx`, `apple-icon.tsx`): passa
  dal germoglio all'ensō (D7). Si disegna con il segno di §2, in un riquadro
  pieno della carta (l'icona di un'app è l'unico posto dove il riquadro è
  obbligatorio). **[cambiato con la #260]** Il riquadro è sumi, non la carta
  (v2, D20). **[cambiato con la #263]** I due file non ci sono più: l'icona è
  un PNG di `public/`, generato da `scripts/generate-pwa-icons.mjs`.
- **Le pagine legali** (#135): non esistono ancora.
- **Nel codice, non nel disegno**: verificare che `/category` rifiuti zero
  categorie anche sul server. Oggi il bottone non è spento a zero scelte, e il
  cancello dell'onboarding (`app/(onboarding)/layout.tsx`) conta le categorie
  per decidere se l'onboarding è finito.
