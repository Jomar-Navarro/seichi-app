# Scheda — Conti

> Fase 30 (#225), passo 3. Si incolla in Claude Design **dopo**
> `docs/design/zen-glass-v2.md`, che ha la precedenza su tutto ciò che qui non
> è detto. I rimandi «v2 §n» e «Dn» puntano a quel file. Il riferimento visivo
> è la home approvata (A2, canvas «Seichi · Home (Fase 30)») e Movimenti
> (canvas «Seichi · Movimenti (Fase 30)»): stessi materiali, stessa riga,
> stessa lista.
> Il contenuto descritto è quello dell'app di oggi (2026-12-01); le differenze
> volute sono segnate **[cambia]**, e quelle che cambiano cosa fa l'app, non
> solo come appare, **[cambia cosa fa]**: si confermano guardando il mockup.
> Copre due pagine, `/conti` e `/conti/[id]`, e il pannello del conto.
> **Mockup approvato da Jomar il 2026-12-01** (canvas «Seichi · Conti
> (Fase 30)»), compresi i due [cambia cosa fa]: lo swipe esce (v2 D15) e un
> conto archiviato si riattiva anche dal suo dettaglio.
> **Fatta nella 30e (#245)**: gli scostamenti voluti dal canvas sono in
> `docs/storia/fase-30e-conti.md`.

---

## 1. A cosa serve

Conti dice **dove sta il denaro** (la giacenza, glossario di `CLAUDE.md`).
Con la D11 entra nella barra in basso: diventa una pagina che si apre spesso,
non una che si raggiunge da un link in home. Si apre per tre ragioni, in
quest'ordine di frequenza:

1. **Guardare quanto c'è su ogni conto** («quanto ho in contanti?»).
2. **Aprire un conto** per vederne i movimenti: l'estratto conto.
3. **Gestire i conti**: crearne uno, correggerne il nome o il saldo iniziale,
   archiviarlo, riattivarlo.

Il gesto principale è **toccare una riga** per aprire il conto. Il «+» resta
nella barra in basso, come in home: un movimento aperto dal dettaglio di un
conto parte da quel conto (#112).

## 2. `/conti`, dall'alto in basso (telefono, 414 px)

### Intestazione

«Conti», titolo di pagina (28/600, v2 §4), a sinistra. A destra un solo
comando (v2 §8, intestazione di pagina): l'azione di testo **«Nuovo conto»**
con il «+» davanti, 16/500, nell'inchiostro principale.

- **[cambia]** Oggi «Nuovo conto» è un bottone a pastiglia con ombra; sul
  computer diventa il bottone principale pieno e si ripete in fondo alla lista
  come riga tratteggiata. Diventa un'azione di testo, una volta sola, a ogni
  larghezza: il pieno della schermata è il «+» (v2 §8, «uno per schermata al
  massimo»), e lo stesso comando due volte è nella lista di v2 §14.
- **[cambia]** Oggi sotto il titolo c'è «3 conti attivi»: esce, perché lo dice
  già l'etichetta del saldo qui sotto (v2 §11, un dato una volta per
  schermata).

### Il saldo

**L'unico vetro della pagina** (D12, v2 §3): raggio 28, il riflesso in alto,
l'unica ombra.

- L'etichetta **«Saldo · 3 conti attivi»** (14/400, testo secondario), la
  parola del glossario; toccandola si apre sotto la frase (D5): «Somma dei
  saldi dei conti attivi. Quelli archiviati restano fuori.» È la stessa frase
  della home, perché è lo stesso numero dalla stessa vista.
- La cifra protagonista: 40/44 a 600, centesimi ridotti (v2 §5), **neutra**
  anche quando è negativa, con il segno «−» (un saldo non è né buono né
  cattivo).
- **[cambia]** Oggi sul computer sotto la cifra c'è la spiegazione per esteso:
  va dietro il tocco, come in home.

Nient'altro nel vetro: niente grafico della distribuzione fra i conti. La
lista qui sotto la dice già, conto per conto, in cifre (v2 §9, «un numero si
scrive»).

### La lista dei conti

Un gruppo di **pietra piatta** (D12), con le righe divise da una linea
sottile, come la lista dei movimenti (D3). Nessun titolo di sezione: è la
pagina stessa. Ordine: quello di oggi (di creazione).

**[cambia]** Oggi ogni conto è una card di vetro con la sua ombra.

**La riga** (v2 §8: la stessa riga dei movimenti, applicata a un conto):

- a sinistra l'icona del tipo di conto (banca, banconote, salvadanaio,
  freccia che sale) a 22, **al tratto, nel colore del conto, senza
  pastiglia** (D13);
- il titolo: il nome del conto, 16/500;
- **[cambia]** nessun sottotitolo. Oggi è il tipo («Corrente»): il tipo di
  conto è solo decorativo (Fase 20a) e lo dice già l'icona, e quasi sempre
  anche il nome («Conto corrente»). La riga ha una linea sola;
- a destra il saldo del conto, 16/500, in cifre tabellari, **neutro**, con
  il «−» se è negativo;
- tutta la riga apre il conto. Niente «›»: la riga è già tutta un bottone
  (v2 §14).

Il colore del conto lo sceglie l'utente e dice **quale conto**, non un tipo
di movimento: è lo stesso colore del pallino nel chip della home quando quel
conto è scelto.

**[cambia cosa fa]** Oggi una riga si trascina verso sinistra (sul computer
basta passarci sopra col mouse) e scopre due tasti, Modifica e Archivia.
**Lo swipe esce.** Modifica e Archivia restano a un tocco di distanza dentro
il conto (§3), e il pannello è l'unico posto dove si gestisce un conto. Il
perché, dalla v2:

- **una cosa, una forma** (§2): è l'unica riga dell'app che si trascina; i
  movimenti, che si correggono molto più spesso, non lo fanno;
- **la calma viene dall'ordine**: un comando che si vede solo con un gesto da
  scoprire è un comando che una persona non trova, e il tasto «Modifica» nel
  dettaglio esiste proprio perché lo swipe non bastava (#62);
- dentro un foglio solo (D3) una riga che scorre via scopre il vuoto fra la
  pietra e la carta;
- archiviare è raro: si fa una volta nella vita di un conto, non merita il
  gesto più corto.

Si perde la scorciatoia di due tocchi per archiviare (ora sono: riga,
«Modifica», «Archivia il conto», conferma). Jomar ha accettato il prezzo
guardando il mockup (2026-12-01).

### Archiviati

Compare solo se esiste almeno un conto archiviato.

- Titolo di sezione **«Archiviati»** (18/600, v2 §8) e, sotto, una riga di
  testo secondario: «Fuori dal saldo. I loro movimenti restano.»
  **[cambia]** Oggi è un'etichetta da 12 spaziata, «Archiviati · 1».
- Un secondo gruppo di pietra piatta, con le stesse righe dei conti attivi.
  Differenze, e solo queste: icona e saldo in testo secondario invece che nel
  colore del conto e nell'inchiostro principale; a destra, sotto il saldo,
  l'azione di testo **«Riattiva»** (14/500, inchiostro principale), con un
  bersaglio di 44.
- **[cambia]** Oggi le righe archiviate sono tutte a opacità 55%: il testo
  scende sotto il contrasto di WCAG AA. Diventano piene, e la differenza la fa
  il testo secondario.
- **[cambia]** Oggi «riattiva» è minuscolo e blu (l'inchiostro ao): un comando
  non è colorato (v2 §6), e il minuscolo di frase vuole la maiuscola iniziale.
- Toccare la riga apre il conto archiviato, come oggi.

### Barra in basso

Quella della home, con **Conti** attiva (D11).

## 3. `/conti/[id]`, il conto (telefono, 414 px)

È l'estratto conto: il saldo del conto, i suoi fatti, i suoi movimenti.

### Intestazione

Freccia indietro a sinistra (è una pagina di secondo livello, v2 §8), il nome
del conto come titolo di pagina, e a destra un solo comando: l'azione di testo
**«Modifica»**, che apre il pannello del conto (§4).

**[cambia]** Oggi «Modifica» è un bottone a pastiglia dentro la card del
saldo, e il nome del conto compare due volte (nel titolo e nella card, con la
sua icona): resta solo nel titolo.

### Il saldo del conto

Il vetro della pagina (D12), con dentro:

- l'etichetta **«Saldo»**; toccandola, la frase (D5): «Quanto c'è adesso su
  questo conto: il saldo iniziale più i suoi movimenti.»
  **[cambia]** Oggi sotto la cifra c'è sempre «giacenza attuale di questo
  conto»;
- la cifra protagonista, come in `/conti`: 40/44 a 600, neutra;
- sotto, una riga di testo secondario: **«Saldo iniziale € 1.800,00»**. È il
  fatto del conto che la lista dei movimenti non mostra (#62).
  **[cambia]** Oggi sta sotto una linea, con un'etichetta da 11 e la cifra da
  13: diventa una riga sola, nelle misure della v2.

Per un **conto archiviato**, in fondo al vetro una riga in testo secondario,
«Archiviato: fuori dal saldo.», e accanto l'azione di testo **«Riattiva»**.
**[cambia cosa fa]** Oggi un conto archiviato si riattiva solo dalla sua riga
in `/conti`; dentro il conto non c'è un modo. Lo aggiungo perché è il posto
dove una persona arriva dopo averlo toccato, e la riga resta com'è.

### I movimenti del conto

- Titolo di sezione **«Movimenti»** (18/600). **[cambia]** Oggi è
  un'etichetta da 12 spaziata.
- **La stessa lista** di home e Movimenti (D3, v2 §8): il gruppo di pietra
  piatta, i giorni, la riga. Due cose dipendono dal fatto che la lista è su un
  conto solo:
  - senza nota, la riga ha **una linea sola** (D9: il conto si scrive solo
    quando la lista mostra tutti i conti);
  - un **trasferimento** prende il segno dal punto di vista di questo conto:
    «−» se esce, «+» se entra, sempre senza colore.
- In fondo, **«Carica altri»**, il bottone secondario di Movimenti.

## 4. Il pannello del conto

Lo apre «Nuovo conto» in `/conti` e «Modifica» nel conto. È un pannello della
v2 §8: dal basso sul telefono, centrato sul computer; titolo in alto a
sinistra («Nuovo conto» o «Modifica conto»), la «×» in alto a destra.

### I campi, dall'alto

1. **Nome del conto**: un campo della v2 §8 (52, testo da 16, etichetta
   sopra da 14), segnaposto «Es. Conto corrente, Contanti…». Al massimo 50
   caratteri.
2. **Tipo**: quattro chip su una riga (v2 §8), ognuno con la sua icona al
   tratto e il nome: Corrente, Contanti, Risparmio, Investimento. Il chip
   scelto ha il fondo di pietra più scuro e il testo a 500, come un filtro
   attivo di Movimenti.
3. **Colore**, facoltativo: cinque pastiglie piene da 32 (bersaglio 44): blu,
   verde, oro, viola, rosso. La scelta si vede da un anello attorno alla
   pastiglia, nell'inchiostro principale; toccarla di nuovo la toglie. Senza
   una scelta il conto prende il colore del suo tipo (come oggi).
4. **Saldo iniziale**: il campo dell'importo, con a sinistra il comando ± che
   lo rende negativo (il tastierino di iOS non ha il meno, #175). Sotto, in
   testo secondario:
   - nuovo conto: **«Il punto di partenza del conto. Non è un'entrata né una
     spesa.»**
   - modifica: **«Cambiarlo sposta il saldo. Non crea entrate né spese.»**

   **[cambia]** Oggi le due frasi hanno un trattino lungo e una virgola dove
   va un punto (v2 §11).

In fondo, il bottone principale **«Salva conto»**, che diventa
«Salvataggio…» mentre scrive.

### Archiviare ed eliminare (solo in modifica)

Sotto il bottone principale, separate da 24, le azioni sul conto: azioni di
testo, mai bottoni pieni.

- **«Archivia il conto»**, nell'inchiostro principale: archiviare non perde
  niente e si annulla con «Riattiva», quindi non è rosso (v2 §6).
  **[cambia]** Oggi l'icona di Archivia nel vassoio è rossa.
  Al primo tocco diventa **«Conferma archiviazione»** e sotto compare la
  frase: «Sparirà dai selettori. I suoi movimenti e il suo storico restano.»
- Se è l'ultimo conto attivo, al posto del comando la frase in testo
  secondario: «Questo è il tuo unico conto attivo: ogni movimento deve
  appartenere a un conto.»
- **«Elimina il conto»**, nell'**inchiostro aka**: c'è **solo se il conto non
  ha nessun movimento** (#62), e lì eliminare non si annulla, quindi è
  l'unico rosso della pagina. Al primo tocco: «Conferma eliminazione» e la
  frase «Non ha movimenti: eliminarlo non toglie niente, ma non si può
  annullare.» **[cambia]** Oggi la frase ha un trattino lungo.
- Un rifiuto del server (regole ricorrenti attive sul conto, ultimo conto)
  compare sotto il comando, nell'inchiostro aka, con le frasi di oggi.

## 5. Gli stati

| stato | cosa si vede |
|---|---|
| **caricamento** (`/conti`) | lo scheletro: titolo, il vetro con un blocco al posto della cifra, il gruppo con tre righe vuote, nelle forme vere |
| **caricamento** (il conto) | il titolo vero (il nome arriva con la pagina), il vetro, il gruppo dei movimenti con righe vuote |
| **errore di lettura** (`/conti`) | sotto il titolo, «Non è stato possibile caricare i conti.» e il bottone secondario «Riprova» (`LoadError`). **[cambia]** Oggi è una riga di testo grigio senza via d'uscita, e sparisce anche il titolo |
| **errore dei movimenti** (il conto) | il vetro col saldo resta; al posto della lista «Non è stato possibile caricare i movimenti.» e «Riprova» |
| **conto non trovato** | titolo «Conti» con la freccia indietro, e la frase «Conto non trovato.» (un link vecchio, un conto eliminato) |
| **nessun movimento** (il conto) | dentro il gruppo, «Ancora nessun movimento su questo conto» e il bottone secondario «Nuovo movimento», che parte da questo conto |
| **nessun conto** | non si raggiunge dall'interfaccia (l'onboarding crea il primo conto e l'ultimo non si archivia): resta lo stato vuoto di oggi, «Ancora nessun conto», senza tavola |

## 6. Sul computer (1440 px)

Stessi pezzi, stesso ordine. **Conti ha poco contenuto**, quindi resta in
**una colonna di lettura** larga al massimo 640, centrata nello spazio a
destra della barra laterale (v2 §14: niente pagina larga con una card in un
angolo).

- **Barra laterale** della home, con **Conti** attiva.
- **[cambia]** Oggi da 1280 px il saldo sta in una colonna a sinistra e i
  conti in una a destra. Con tre o quattro righe la seconda colonna è quasi
  vuota, e il saldo resta lontano dai numeri che somma: torna sopra, come sul
  telefono (v2 §2, il computer aggiunge colonne solo quando c'è da riempirle).
- **[cambia]** La riga non schiarisce più al passaggio del mouse con il
  vassoio che scorre fuori: al passaggio il fondo della riga si scurisce
  appena, come ogni riga toccabile.
- Il conto (`/conti/[id]`) nella stessa colonna da 640: la lista dei
  movimenti è la stessa di Movimenti, ma senza filtri e senza budget non ha
  bisogno della colonna di destra.

## 7. I dati del mockup

Gli stessi di home e Movimenti, perché i mockup si confrontino: novembre
2026, oggi è il 24.

**Conti attivi**:

| conto | tipo | colore | saldo |
|---|---|---|---|
| Conto corrente | corrente | blu | € 3.214,60 |
| Contanti | contanti | verde | € 85,00 |
| Conto risparmio | risparmio | oro | € 6.400,00 |

**Saldo · 3 conti attivi: € 9.699,60**, come in home.

**Archiviato**: Carta prepagata, tipo contanti, colore viola, saldo € 12,40
(fuori dal saldo: è la prova che la somma non lo conta).

**Il conto «Conto corrente»**: saldo € 3.214,60, saldo iniziale € 1.800,00.
I primi movimenti, dalla lista di Movimenti tolti quelli degli altri conti:

| giorno | categoria | sottotitolo | importo |
|---|---|---|---|
| Oggi | Alimentari (con ricevuta) | Spesa della settimana | − € 42,80 |
| Oggi | Ristoranti | Pranzo con Marta | − € 18,50 |
| Ieri | Conto corrente → Conto risparmio | (una riga sola) | − € 200,00 |
| 22 novembre | Abbonamenti | Spotify | − € 11,99 |
| 21 novembre | ETF (investimento) | PAC mensile | − € 300,00 |
| 20 novembre | Viaggio in Giappone (risparmio) | → Conto risparmio | − € 150,00 |
| 18 novembre | Rimborsi | Spese mediche | + € 200,00 |
| 16 novembre | Alimentari | Mercato del sabato | − € 38,60 |

La spesa di Trasporti di ieri non c'è: è sui Contanti. Il trasferimento qui ha
il «−» (esce da questo conto) e nessun colore.

## 8. Le tavole da consegnare

| # | pagina | larghezza | tema | stato |
|---|---|---|---|---|
| 1 | `/conti` | telefono 414 | chiaro | i dati qui sopra, con l'archiviato |
| 2 | `/conti` | telefono 414 | scuro (*sumi*, D2) | come la 1 |
| 3 | `/conti` | telefono 414 | chiaro | spiegazione aperta sotto «Saldo · 3 conti attivi» (D5) |
| 4 | il conto | telefono 414 | chiaro | Conto corrente, i movimenti qui sopra |
| 5 | il conto | telefono 414 | scuro | come la 4 |
| 6 | il conto | telefono 414 | chiaro | Carta prepagata, archiviata: la riga «Archiviato: fuori dal saldo.» con «Riattiva»; in lista due movimenti di settembre (Trasporti «Metro» − € 1,50 il 12, Ristoranti «Caffè» − € 2,10 il 3) |
| 7 | pannello | telefono 414 | chiaro | «Modifica conto» su Conto corrente, con «Archivia il conto» |
| 8 | pannello | telefono 414 | chiaro | «Modifica conto» su un conto senza movimenti («Conto deposito», appena creato, € 0,00): «Archivia il conto» ed «Elimina il conto», quest'ultimo al passo «Conferma eliminazione» con la sua frase |
| 9 | pannello | telefono 414 | chiaro | «Nuovo conto» vuoto: tipo Corrente preselezionato, nessun colore scelto |
| 10 | `/conti` | telefono 414 | chiaro | errore di lettura |
| 11 | `/conti` | computer 1440 | chiaro | come la 1, nella colonna di lettura |
| 12 | il conto | computer 1440 | scuro | come la 4 |
| 13 | `/conti` | telefono 414 | chiaro | caricamento |

## 9. Da controllare guardando le tavole

- Il saldo di ogni conto si legge in un secondo, senza toccare.
- Una sola cosa piena nell'inchiostro principale per schermata: il «+» (nel
  pannello, «Salva conto»).
- La lista dei conti e la lista dei movimenti sono lo stesso foglio: stessa
  pietra, stesse linee, stessa riga.
- Nessun saldo colorato, nemmeno uno negativo.
- Il colore del conto non si confonde con il colore di un tipo di movimento:
  sulla tavola 4 l'icona blu del conto non deve sembrare un investimento (ao).
  Guardato il 2026-12-01: non si confonde, e il colore resta sull'icona del
  conto (v2 D16).
- «Modifica» si trova senza sapere di dover trascinare.
- Gli archiviati si distinguono dagli attivi senza diventare illeggibili.
- L'unico rosso è «Elimina il conto», e solo sulla tavola 8.
- Sul computer la pagina non sembra vuota: una colonna sola, piena.

## 10. Cosa resta fuori

- Il form del movimento aperto dal conto: ha la sua scheda (il pannello del
  movimento).
- I trasferimenti fra conti come comando di questa pagina («Sposta denaro»):
  oggi un trasferimento si registra dal «+», e una seconda porta sarebbe una
  funzione nuova, non una rifinitura.
- L'ordine dei conti scelto dall'utente: idem.
- Il movimento delle animazioni (Fase 29), compreso lo scorrimento del
  pannello.
- Nel codice, non nel disegno: togliere lo swipe toglie anche il velo a tutto
  schermo, la cattura del puntatore e la guardia contro i due vassoi aperti
  (`AccountsPageClient`), cioè la metà del file.
