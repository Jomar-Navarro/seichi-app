# Scheda — Il computer: pagine che riempiono lo schermo

> Fase 30 (#225), issue #261. Si incolla in Claude Design **dopo**
> `docs/design/zen-glass-v2.md`, che ha la precedenza su tutto ciò che qui non
> è detto. I rimandi «v2 §n» e «Dn» puntano a quel file. I pezzi (righe,
> gruppi di pietra, card, bottoni, campi) **non cambiano**: il riferimento
> visivo sono i canvas approvati di home, Movimenti, Conti, Impostazioni e
> «Dove l'app si presenta». Questa scheda decide solo **come le pagine
> occupano lo schermo del computer**.
> Il contenuto descritto è quello dell'app di oggi (2026-12-09). Le differenze
> volute sono segnate **[cambia]**. Quelle che cambiano cosa fa l'app, non solo
> come appare, sono segnate **[cambia cosa fa]**. Dove le strade sono due,
> la scheda le chiama **A** e **B** e chiede una tavola per ciascuna: si
> sceglie guardandole.
>
> **Mockup approvato da Jomar il 2026-12-09** (canvas «Seichi · Il computer
> (Fase 30, #261)», 16 tavole), con tre scelte: Impostazioni nella variante
> **A**, l'**ingrandimento** sugli schermi grandi (A del §3) e la colonna dei
> **versamenti recenti** in Obiettivi. Le due regole che valgono per tutta
> l'app sono nella v2 (D21, D22).

---

## 1. Il problema

Jomar ha fatto degli scatti a 1718 e 3440 px. Una ricognizione con un account
di prova li ha ripetuti su tutte le pagine dell'app, da 1024 a 3440 px. Le
pagine stanno in **colonne di larghezza fissa**, centrate nello spazio a
destra della barra laterale (larga 256), e quelle colonne non crescono con lo
schermo:

| colonna | pagine | a 1440 | a 2560 |
|---|---|---|---|
| **640** | le sottopagine di Impostazioni (profilo, email, password, elimina, categorie, ricorrenti, blocco, importa, esporta), Conti, il conto | metà dello spazio | un quarto |
| **1070** | home, Movimenti, Obiettivi, Investimenti, Analisi, Impostazioni | piena | ~600 vuoti per lato |

A questo si aggiungono le pagine **vuote anche in verticale**:

- **Blocco con PIN**: un titolo e tre righe di testo. Sul computer il PIN non
  si imposta, quindi la pagina non ha niente da fare.
- **Email**, **Password**, **Profilo**, **Elimina**: un modulo di 1-3 campi in
  alto, e sotto il vuoto.
- **Ricorrenti**: tre regole in alto e «Aggiungi ricorrente» ancorato in
  fondo alla finestra, con il vuoto in mezzo. Stessa cosa per **Importa** con
  «Continua».
- **Conti**: il saldo e tre righe.
- **Obiettivi** e **Investimenti**: una riga di card, poi niente.
- **Analisi**: il grafico e la ciambella in alto, metà schermo vuota sotto.

La regola di oggi viene dalla v2 §14: «le pagine con poco contenuto restano in
una colonna di lettura». Sul canvas a 1440 reggeva: una colonna sola e piena
(scheda Conti §9). Sullo schermo vero di Jomar la colonna è un francobollo.
**Il difetto non è la colonna, ma che sia sola**: sul computer la pagina con
poco contenuto deve stare **accanto a qualcosa di utile**, non in mezzo al
vuoto. E il qualcosa di utile c'è quasi sempre: la pagina da cui si è venuti.

## 2. Le soglie: cosa non cambia

- **Telefono e tablet restano come sono** (414, 768, 1024). Oggi il
  «computer» comincia a 1024 (`lg:`), dove c'è la barra laterale, ma 1024 è
  anche un iPad in orizzontale. **Ogni novità di questa scheda comincia a
  1280** (`xl:`). Fra 1024 e 1279 l'app resta quella di oggi.
- **A 1440 home e Movimenti non cambiano**: sono già piene.
- I pezzi non cambiano misura: una riga è alta quanto oggi, un campo è largo
  come sul telefono. Lo spazio in più si dà con **colonne**, non allargando le
  cose (v2 §2: il computer aggiunge colonne, non varianti).

## 3. La regola della larghezza

Una regola sola per tutte le pagine, in tre fasce:

1. **Da 1280 a ~1900**: il contenitore cresce con la finestra fino a un
   **tetto di 1440** (contenuto più margini). Oggi è 1152. A 1440 di finestra
   non cambia niente (lo spazio a destra della barra è 1184); a 1920 restano
   ~110 per lato invece di ~300.
2. **Dentro il contenitore**, le griglie **aggiungono colonne** invece di
   allargare le card: obiettivi, posizioni, conti. Una card ha una larghezza
   naturale (~320-360); la riga ne contiene quante ci stanno.
3. **Sugli schermi molto grandi** (da ~2200 di larghezza **e** ~1100 di
   altezza) l'app intera **si ingrandisce**, barra laterale compresa: il
   precedente è `.auth-scale` della #247, cioè 1,2 o 1,35 con le misure del
   mockup moltiplicate. Uno schermo da 2560 a scala 100% ha i caratteri
   minuscoli. Lo spazio in più va restituito a chi legge, non riempito di
   altre colonne.
   - **A, scelta** · l'ingrandimento (**1,25** da 2200×1100). **[cambiato nel codice]** Il secondo gradino, 1,5 da 3000×1300, è uscito: a 3440 Jomar lo ha visto troppo grande.
     A 2560 la finestra vale ~2050 «punti del mockup»: il contenitore da 1440
     resta con ~170 per lato.
   - **B, scartata** · nessun ingrandimento: il contenitore resta a 1440 e i
     lati restano vuoti, con lo sfondo della carta.
   - **Scartata**: la filigrana dell'ensō sui lati, come nelle pagine di
     accesso. Dentro l'app un segno decorativo sotto i numeri è ciò che D8 ha
     tenuto fuori.

## 4. Impostazioni: l'elenco e la pagina affiancati

**[fatto nel codice, #261 pezzo 2, con una modifica di Jomar: a `/impostazioni` l'indice pieno di oggi, l'elenco affiancato solo nelle sottopagine, il pannello largo quanto lo spazio]** **[cambia cosa fa]** Da 1280 Impostazioni diventa **un elenco a sinistra e la
sottopagina a destra**, come Mail o le Impostazioni di un sistema operativo.
Da una sezione si passa all'altra senza tornare indietro, e la sottopagina
non è più una colonna da telefono in mezzo al vuoto.

- **A sinistra**, larga **360**, la pagina Impostazioni del telefono con le
  sue righe (Account, Preferenze, Budget, Dati, Sicurezza, il gruppo finale e
  la versione). Scorre da sola, se è più alta della finestra.
- **La riga della sottopagina aperta** ha il fondo della voce attiva della
  barra laterale (v2 §10: la voce attiva si riconosce dal fondo).
- **A destra**, nello spazio che resta (~700 a 1440), la sottopagina con il
  suo titolo e **senza freccia indietro**. Il contenuto è largo al massimo
  **560**, allineato a sinistra: un modulo da 1-3 campi non si allarga.
- **L'indirizzo segue la scelta** (`/impostazioni/password`): un link porta
  ancora a una sottopagina, e il tasto indietro del browser torna a quella di
  prima.
- **A, scelta** · **a `/impostazioni`**, senza sottopagina, a destra ci sono
  **Preferenze e Budget**: tema, lingua, valuta e il budget, i soli gruppi che
  si usano sul posto (D17, nessun segno in fondo). A sinistra resta l'elenco
  delle righe che aprono qualcosa, con in cima una voce «Generali», attiva.
  Sul telefono la pagina resta una sola.
- **B, scartata** · l'elenco a sinistra è **tutta** la pagina del telefono, con le
  tendine e il budget, e a `/impostazioni` la destra mostra **Profilo**.
  L'elenco è identico al telefono, ma la pagina a sinistra è lunga e la prima
  sottopagina non è stata scelta da nessuno.
- **[cambia]** Oggi da 1024 Impostazioni è in due colonne di gruppi (scheda
  Impostazioni §5). Fra 1024 e 1279 resta così.

**Le sottopagine dentro il pannello**:

- **Profilo, Email, Password, Elimina**: il modulo in alto e il bottone
  principale **subito sotto l'ultimo campo**, non in fondo alla finestra
  (D18: segue il contenuto). Il vuoto sotto c'è, ma accanto c'è l'elenco, e la
  pagina non sembra persa.
- **Categorie**: le cinque sezioni per tipo, ciascuna con le sue righe su
  **due colonne** quando il pannello lo permette (come le categorie
  dell'onboarding sul computer).
- **Ricorrenti**: **[cambia]** «Aggiungi ricorrente» non è più ancorato in
  fondo alla finestra, ma segue l'ultima regola. Il buco in mezzo sparisce.
- **Importa**: **[cambia]** come Ricorrenti, «Continua» segue la zona del
  file. Nei passi successivi (anteprima, colonne) il pannello è largo quanto
  serve alla tabella.
- **Esporta**: il modulo di oggi, nel pannello.

**Blocco con PIN sul computer**: **[cambia cosa fa]** la voce **non apre
più una pagina** quando non c'è un PIN da togliere. La riga è spenta, con il
valore «Su telefono e tablet». Un tocco sull'etichetta apre la spiegazione
(D5) con la frase di oggi (`appLock.computerUnavailable`): niente da fare,
quindi niente pagina. Se un PIN impostato altrove c'è già
(`computerExisting`), la riga dice «Attivo» e apre il pannello, con la frase e
il comando «Togli il PIN».

## 5. Conti: la lista e il conto affiancati

**[fatto nel codice, #261 pezzo 3]** **[cambia cosa fa]** Da 1280 Conti diventa come Impostazioni: **a sinistra
la lista, a destra il conto**.

- **A sinistra**, larga **400**: il saldo («Saldo · 3 conti attivi»), le righe
  dei conti, gli archiviati, il «+». Com'è oggi nella colonna da 640.
- **La riga del conto aperto** ha il fondo della voce attiva.
- **A destra**: la pagina del conto di oggi (`/conti/[id]`), con il saldo, il
  saldo iniziale, «Modifica» e i suoi movimenti, senza freccia indietro.
- **A `/conti`**, senza un conto scelto, a destra c'è **il conto guardato**
  (il cookie, glossario di CLAUDE.md), o il primo conto attivo se il cookie
  non c'è. L'indirizzo **non cambia** finché non si tocca una riga: l'URL è
  un'istruzione, il cookie una memoria.
- **Scartata**: Conti in griglia di card, che direbbe «oggetto» dove la v2
  vuole un foglio (D3), e lascerebbe i movimenti a un'altra pagina.
- **[cambia]** La scheda Conti §6 aveva tenuto una colonna sola da 640,
  approvata il 2026-12-01. Da 1280 lascia il posto alla coppia; fra 1024 e
  1279 resta.

## 6. Le altre pagine

**[fatto nel codice, #261 pezzo 4: Obiettivi con i versamenti recenti, Analisi con il grafico alto quanto la finestra]**

- **Home**: a 1440 invariata. Da 1920 cresce fino al tetto (§3): la colonna dei
  movimenti recenti si allarga, e la colonna di destra (Messi da parte,
  Analisi) resta larga ~400. Nessun pezzo nuovo.
- **Movimenti**: la lista e la colonna dei filtri crescono fino al tetto; la
  colonna dei filtri resta larga quanto oggi.
- **Obiettivi**: **[cambia]** la griglia aggiunge colonne (card da ~340:
  3 a 1440, 4 al tetto) invece di fermarsi a 3. Con due obiettivi la riga
  resta corta, e sotto la griglia c'è il vuoto. **Da guardare sul canvas**: con
  pochi obiettivi la pagina regge così? **[cambia cosa fa], scelto**: no, e
  accanto alla griglia c'è una colonna larga 360 con i **versamenti
  recenti** agli obiettivi (i movimenti `risparmio`, le righe di Movimenti,
  con il giorno e la destinazione nel sottotitolo). La griglia, più stretta,
  ha due colonne a 1440.
- **Investimenti**: com'è oggi da 1280, a sinistra ciò che riassume
  (capitale versato, composizione) e a destra ciò che elenca (posizioni, per
  tipologia). Con il tetto più largo le due colonne crescono insieme. Il
  passaggio della pagina alla v2 (l'etichetta in maiuscolo spaziato, la card
  tinta) non è di questa scheda: le tavole la disegnano con i pezzi della v2,
  senza deciderne il contenuto.
- **Analisi**: **[cambia]** il grafico del flusso e la ciambella prendono
  **l'altezza della finestra**, non una fissa: il grafico arriva a ~45% della
  finestra (minimo 320), la ciambella lo segue. Sotto restano le sezioni di
  oggi.
- **Il report stampabile** (`/analisi/report`): fuori, è una pagina per la
  carta.

## 7. Gli stati

| stato | cosa si vede |
|---|---|
| **sottopagina in caricamento** | l'elenco resta fermo e la voce scelta è già attiva; a destra lo scheletro della sottopagina |
| **sottopagina con modifiche non salvate** | come oggi: cambiare voce è come tornare indietro, nessuna domanda in più |
| **lettura fallita a destra** | `LoadError` nel pannello; l'elenco resta usabile |
| **conto non trovato** (link vecchio) | a sinistra la lista, a destra la frase «Conto non trovato.» di oggi |

## 8. I dati del mockup

Gli stessi di home, Movimenti, Conti e Impostazioni: novembre 2026, oggi è il
24, Luca Bianchi.

- **Conti**: Conto corrente € 3.214,60 · Contanti € 85,00 · Conto risparmio
  € 6.400,00 → **Saldo · 3 conti attivi € 9.699,60**; archiviato Carta
  prepagata € 12,40. Il conto aperto è Conto corrente, con i movimenti della
  scheda Conti §7.
- **Impostazioni**: quelli della scheda Impostazioni §6 (budget € 1.200, 18
  categorie, PIN spento).
- **Ricorrenti**: Spotify € 11,99 mensile · Palestra € 39,00 mensile ·
  Affitto € 650,00 mensile, l'ultima in pausa.
- **Obiettivi**: Viaggio in Giappone € 1.200 di € 3.000 · Fondo emergenza
  € 2.500 di € 5.000. Per la tavola a 2560 se ne aggiungono tre: Bici nuova
  € 320 di € 900, Corso di giapponese € 600 di € 600 (raggiunto), Regali di
  Natale € 80 di € 400.
- **Investimenti**: ETF € 300 al mese da giugno → **capitale versato
  € 1.800,00**.

## 9. Le tavole da consegnare

| # | pagina | larghezza | tema | stato |
|---|---|---|---|---|
| 1 | Impostazioni, **A** | 1440 | chiaro | a `/impostazioni`: «Generali» attivo, a destra Preferenze e Budget |
| 2 | Impostazioni, **B** | 1440 | chiaro | a `/impostazioni`: l'elenco intero, a destra Profilo |
| 3 | Impostazioni → Cambia password | 1440 | chiaro | nella forma scelta fra 1 e 2 (Claude Design usi la A) |
| 4 | Impostazioni → Ricorrenti | 1440 | scuro | tre regole, «Aggiungi ricorrente» sotto l'ultima |
| 5 | Impostazioni → Importa | 1440 | chiaro | il primo passo, nessun file scelto |
| 6 | Impostazioni, la riga Blocco con PIN | 1440 | chiaro | la riga spenta «Su telefono e tablet», con la spiegazione aperta |
| 7 | Conti | 1440 | chiaro | lista a sinistra, Conto corrente a destra |
| 8 | Conti | 2560, **A** | scuro | come la 7, ingrandita |
| 9 | Obiettivi | 1440 | chiaro | due obiettivi |
| 10 | Obiettivi | 1440 | chiaro | due obiettivi con la colonna dei versamenti (il confronto del §6) |
| 11 | Obiettivi | 2560, **A** | chiaro | cinque obiettivi |
| 12 | Investimenti | 1440 | scuro | i dati qui sopra |
| 13 | Analisi | 2560, **A** | chiaro | il grafico alto quanto dice il §6 |
| 14 | home | 2560, **A** | scuro | i dati della home |
| 15 | home | 2560, **B** | scuro | come la 14, senza ingrandimento |
| 16 | Impostazioni → Esporta | 2560, **A** | chiaro | il modulo di oggi |

## 10. Da controllare guardando le tavole

- Nessuna pagina sembra una colonna persa nella finestra, a 1440 come a 2560.
- L'elenco di Impostazioni e la lista dei conti sembrano la stessa cosa: una
  colonna da cui si sceglie, con la voce attiva nel fondo, come la barra
  laterale.
- Due colonne affiancate non sembrano due app: stessa pietra, stesse righe,
  nessuna superficie nuova (D12).
- Un modulo da tre campi non è stato allargato a riempire il pannello.
- A 2560 con **A** i caratteri hanno la misura che si leggerebbe a 1440, e i
  lati non sembrano vuoti; con **B** si vede quanto lo sono.
- Nessun bottone principale resta solo in fondo alla finestra, staccato da
  ciò che conferma.

## 11. Cosa cambia nella v2

Fatto con l'approvazione: la v2 §14 cambia la voce «Una pagina larga con una
card in un angolo e il resto vuoto: le pagine con poco contenuto restano in
una colonna di lettura» in: **sul computer una pagina con poco contenuto sta
accanto alla pagina da cui si sceglie** (elenco e dettaglio), e **lo spazio
in più di uno schermo grande si restituisce ingrandendo, non aggiungendo
colonne vuote**. Sono D21 e D22.

## 12. La barra laterale

**[fatto nel codice, #295]** Non era di questa scheda: è il canvas «Seichi · Barra
laterale», variante **C**, scelta da Jomar il 2026-12-15 (D31).

- **Dove sta**: staccata di 12 dai bordi, larga 244, raggio 28, nel materiale della
  barra in basso. Finisce a 256, dove le pagine cominciavano già: per loro non
  cambia niente.
- **Dall'alto**: il marchio, «Nuovo movimento», Home, Movimenti, Conti e Obiettivi;
  una linea; Investimenti, Analisi e Viaggi.
- **In fondo**: Impostazioni; una linea; chi è entrato, con avatar, nome ed email; il
  tema a tre icone ed «Esci», a un tocco. Su una finestra bassa scorrono solo i due
  gruppi in alto.
- **Chi è entrato è un'informazione**, non un comando. Diventa un bottone con il
  cambio di account (#292), nello stesso posto e con la stessa misura.
- **Da 1024 la barra è intera**, sotto c'è quella in basso. Una barra stretta, di sole
  icone, fra 1024 e 1279 non è stata disegnata.

## 13. Cosa resta fuori

- **Le pagine di accesso e l'onboarding**: già sistemati per gli schermi
  grandi con la #247.
- **Il pannello del movimento** e i fogli: sul computer sono già dialoghi
  centrati, larghi 560.
- **Il report stampabile**: è per la carta.
- **Il telefono e il tablet**: nessuna tavola, devono restare identici. Si
  verificano negli scatti prima e dopo del collaudo.
