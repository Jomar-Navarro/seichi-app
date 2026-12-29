# Scheda — Impostazioni

> Fase 30 (#225), passo 3. Si incolla in Claude Design **dopo**
> `docs/design/zen-glass-v2.md`, che ha la precedenza su tutto ciò che qui non
> è detto. I rimandi «v2 §n» e «Dn» puntano a quel file. I riferimenti visivi
> sono i canvas approvati di home, Movimenti e Conti: stessi materiali, stessi
> gruppi, stessi chip.
> Il contenuto descritto è quello dell'app di oggi (2026-12-01); le differenze
> volute sono segnate **[cambia]**, e quelle che cambiano cosa fa l'app, non
> solo come appare, **[cambia cosa fa]**: si confermano guardando il mockup.
> **Mockup approvato da Jomar il 2026-12-01** (canvas «Seichi · Impostazioni
> (Fase 30)»), compresi i due [cambia cosa fa]: l'avviso del job in cima alla
> pagina e la frase sulla conversione dentro la tendina della valuta. Le
> frecce in fondo alle righe sono diventate una regola della v2 (D17).
> Copre la pagina `/impostazioni`. Le sottopagine (profilo, email, password,
> blocco, categorie, ricorrenti, importa, esporta, elimina) restano fuori
> (§9).
> **Fatta nella 30f (#246)**: ogni [cambia] e [cambia cosa fa] è fatto; gli
> scostamenti voluti dal canvas (la tendina sul telefono, il suggerimento col
> limite già impostato, la frase dello yen) sono in
> `docs/storia/fase-30f-impostazioni.md`.

---

## 1. A cosa serve

Impostazioni è la pagina che si apre di rado: per cambiare una preferenza,
fissare il budget, raggiungere una funzione di gestione (categorie,
ricorrenti, import ed export) o uscire. Nessuno la guarda per un numero, con
un'eccezione: il budget delle spese variabili, con accanto le uscite fisse e
il disponibile, che vive qui (`#budget`, il passo dei primi passi, #163).

Quindi la pagina deve essere **un indice che si scorre a colpo d'occhio**:
pochi gruppi, ognuno con un nome, ogni riga con una parola sola. Il gesto
principale è **toccare una riga**.

Ci si arriva dal menu del profilo in home (telefono) e dalla barra laterale
(computer). Non è nella barra in basso (D11).

## 2. Le scelte che valgono per tutta la pagina

- **Nessun vetro** (D12). Il vetro è la cosa più importante di una
  schermata, e qui non c'è un numero protagonista. La pagina è fatta solo di
  gruppi di pietra piatta, come Movimenti.
  **[cambia]** Oggi la card del profilo è di vetro con l'ombra.
- **Il titolo di ogni gruppo è un titolo di sezione** (18/600, v2 §8).
  **[cambia]** Oggi sono etichette da 11,5 in maiuscolo spaziato
  («PREFERENZE»), il primo esempio di v2 §14.
- **Meno gruppi**: da nove (più il profilo) a cinque, più due righe finali
  senza titolo. Un gruppo di una riga sola («Automazione», «Categorie») era un
  titolo per una parola.
- **La riga** (v2 §8, adattata a un'impostazione):
  - a sinistra l'icona Lucide a 22, **al tratto, nel testo secondario, senza
    pastiglia** (D13): un'impostazione non ha un tipo, quindi niente colore;
  - il titolo, 16/500, una parola o due;
  - a destra, quando c'è, il valore in testo secondario 16/400 («Italiano»,
    «18», «Attivo»);
  - la freccia «›» in testo secondario **sulle righe che aprono una
    pagina**, e solo su quelle. Qui ha un lavoro, perché nello stesso gruppo
    stanno righe che aprono una pagina, righe che aprono una tendina e campi
    che si scrivono sul posto: la freccia dice quale è quale. Non è la «›»
    dentro una card che è già un bottone (v2 §14);
  - una riga che apre una tendina ha invece la freccia in giù «⌄» accanto al
    valore, come i chip dei filtri.
  **[cambia]** Oggi le icone stanno in quadratini da 36 e le righe sono da
  14 con il sottotitolo da 12.
- **Un comando non è colorato** (v2 §6): «Esci» torna nell'inchiostro
  principale, e il rosso resta su «Elimina il tuo account», l'unica azione
  che perde dati senza ritorno.
  **[cambia]** Oggi «Esci» è rosso, e «Zona pericolo» è un gruppo intero
  tinto di rosso con il suo titolo.
- **Le parole di v2 §10**: «Importa movimenti», «Movimenti ricorrenti».
  **[cambia]** Oggi «Importa transazioni», «Transazioni ricorrenti».
  Insieme alle due voci cambiano i testi che le nominano o le accompagnano,
  o direbbero un nome che non c'è più: il titolo della pagina dell'import,
  l'errore sulla categoria con regole ricorrenti («…eliminala in
  "Transazioni ricorrenti"»), la nota dell'export e l'avviso
  dell'eliminazione dell'account («Perderai per sempre transazioni…»).

## 3. Cosa c'è, dall'alto in basso (telefono, 414 px)

### Intestazione

La freccia indietro (la pagina si apre dal menu del profilo, quindi è di
secondo livello sul telefono) e «Impostazioni», titolo di pagina (28/600).
Nessun comando a destra.

### L'avviso del job (solo quando c'è)

Quando il job notturno è fermo (#47, #160), **sotto il titolo e sopra ogni
gruppo**, una riga a sé in un gruppo di pietra piatta: l'icona del triangolo
nell'accento kin, il testo nell'inchiostro kin («Automazioni ferme», oppure
«Avvisi non aggiornati» se a fermarsi sono state solo le notifiche), la «›».
Apre Movimenti ricorrenti, dove l'avviso si spiega.

**[cambia]** Oggi sta dentro il gruppo «Supporto», in fondo alla prima
colonna, tra «Informazioni» ed «Esci». È l'unica riga della pagina su cui c'è
qualcosa da fare: sta dove si vede per prima. Il kin resta, perché qui il
colore dice uno stato (v2 §6).

### Account

1. **Il profilo**: l'avatar da 40 (la foto o le iniziali), il nome «Luca
   Bianchi», la «›». Apre il profilo (nome e foto).
   **[cambia]** Oggi è una card di vetro con l'avatar da 60, nome, email e una
   pastiglia «modifica». L'email esce da qui, perché la dice già la riga
   sotto (v2 §11: un dato una volta per schermata).
2. **Email**: valore «luca.bianchi@esempio.it» (troncato con i puntini se non
   ci sta), «›». Apre il cambio email.
   **[cambia]** Oggi la riga si chiama «Modifica email» e sta in un gruppo da
   sola, con l'email come sottotitolo: è la seconda volta che compare.
3. **Aggiungi un account** (#292), con uno solo: apre il foglio d'accesso.

### Altri account

Solo con più account su questo dispositivo (#292), subito sotto «Account». Una riga da 64
per ognuno: l'avatar da 40, il nome, l'email; un tocco e ci si passa. In fondo alla riga la
× «Togli», che chiede conferma. Ultima riga «Aggiungi un account»; a cinque, che è il
massimo, al suo posto una frase sotto il gruppo.

### Preferenze

1. **Tema**: sotto il titolo della riga tre chip (v2 §8): **Chiaro**,
   **Scuro**, **Sistema**, quello scelto con il fondo di pietra più scuro e il
   testo a 500, come un filtro attivo. Con «Sistema» scelto, accanto al titolo
   in testo secondario: «ora chiaro».
   **[cambia]** Oggi è un selettore a segmenti con le parole in minuscolo
   («chiaro», «scuro», «sistema») e il sottotitolo «segue il sistema · ora
   chiaro». Diventa il pezzo chip che c'è già, e il minuscolo di frase vuole
   la maiuscola (v2 §4).
2. **Lingua**: valore «Italiano» con «⌄»; apre la tendina (Italiano,
   English).
3. **Valuta**: valore «Euro (€)» con «⌄»; apre la tendina delle cinque valute.
   **[cambia cosa fa]** Oggi sotto la riga c'è sempre la frase «Cambia solo il
   simbolo: gli importi restano quelli che hai scritto, senza conversione.»
   **Si sposta dentro la tendina della valuta**, in cima, prima della lista:
   è un avviso su cosa succede scegliendo, e si legge nel momento in cui si
   sceglie. A riposo la riga dice solo la valuta (D5: la spiegazione dietro un
   tocco). L'avviso sullo yen («Questa valuta non ha decimali…») compare sotto
   la frase quando la valuta evidenziata è lo yen, come oggi.

### Budget

Il gruppo a cui porta il passo «Imposta un budget» dei primi passi.

1. **Spese variabili**, la parola del glossario e il nome che il budget
   globale ha in Movimenti. Sotto, in testo secondario, «Limite al mese». A
   destra il campo dell'importo, scritto sul posto: 44 di altezza, raggio 12,
   testo da 16 allineato a destra, «1.200» con «€» davanti in testo
   secondario. Vuoto, il segnaposto «Nessuno».
   **[cambia]** Oggi la riga si chiama «Limite mensile» con il sottotitolo
   «Solo spese variabili», il campo è da 96 di larghezza e «/ mese» sta fuori
   dal campo. La parola del glossario va nel titolo, dove si legge.
2. **Uscite fisse**: valore «€ 63,97». L'etichetta si tocca (D5) e apre la
   frase: «Gli abbonamenti di questo mese, già registrati e ancora da
   generare. Restano fuori dal limite.»
   **[cambia]** Oggi «Uscite fisse previste», con il sottotitolo sempre
   visibile «Abbonamenti di questo mese, fuori dal limite». La parola del
   glossario è «Uscite fisse».
3. **Disponibile**: valore «€ 2.086,03», neutro. L'etichetta si tocca (D5):
   «Le entrate del mese meno le uscite fisse.» Negativo, il valore prende
   l'inchiostro aka (è uno stato, non un saldo). Senza entrate nel mese, sotto
   l'etichetta resta visibile «Nessuna entrata registrata questo mese»: non è
   una spiegazione, è il motivo per cui il numero è negativo.
   **[cambia]** Oggi «Entrate del mese meno uscite fisse» è sempre visibile.

Sotto il gruppo, quando il disponibile è positivo e diverso dal limite:
l'azione di testo **«Usa il disponibile come limite: € 2.086,03»** e sotto,
in testo secondario, «Quanto resta dopo le uscite fisse. È un tetto, non un
consiglio.»
**[cambia]** Oggi è una card a parte con l'icona della lampadina e la frase
con il trattino lungo. Diventa un'azione di testo: è un comando secondario,
non un oggetto.

### Dati

1. **Categorie**: valore «18», «›».
   **[cambia]** Oggi «Gestisci categorie», in un gruppo «Categorie» tutto suo.
   Il nome della riga è il nome della pagina che apre.
2. **Movimenti ricorrenti**, «›». **[cambia]** Oggi «Transazioni
   ricorrenti», in un gruppo «Automazione» tutto suo.
3. **Importa movimenti**, «›».
4. **Esporta dati**, «›».

### Sicurezza

1. **Password**, «›». Per un account entrato con Google o Facebook la riga
   resta, in testo secondario e senza «›», con il valore «Gestita da Google»
   (o «da Facebook»): il nome del provider si legge da `user.identities`, la
   stessa fonte di `hasPasswordIdentity`.
   **[cambia]** Oggi «Cambia password», e per un account esterno il
   sottotitolo «Accedi con un provider esterno».
2. **Blocco con PIN**: valore «Attivo» o «Spento», «›».
   **[cambia]** Oggi, a PIN spento, la riga non dice niente: un valore assente
   non si distingue da un valore non letto.

### In fondo

Un ultimo gruppo, **senza titolo**, con tre righe:

1. **Esci**: l'icona della porta, nell'inchiostro principale. Esce subito,
   come oggi (uscire non perde niente), e solo da questo dispositivo (#292). Con più
   account chiede da quale: «Solo da questo», «Da tutti e tre», «Annulla».
2. **Esci dagli altri dispositivi** (#292): l'icona dello schermo col telefono. Chiede
   conferma, perché toccata per sbaglio fa rifare l'accesso ovunque, e la conferma dice
   che gli altri escono entro un'ora e che qui si resta. L'esito («Fatto: gli altri
   escono entro un'ora.») sta nella riga: sotto il gruppo cadrebbe accanto a «Elimina il
   tuo account».
3. **Elimina il tuo account**: l'icona del cestino e il testo
   nell'**inchiostro aka**, «›». Apre la pagina di eliminazione, che chiede
   la conferma.

Sotto il gruppo, centrata, una didascalia (12/500, testo secondario):
«Seichi · versione 0.1.0».
**[cambia]** Oggi la versione è una riga «Informazioni» che sembra toccabile
e non fa niente (v2 §2: ogni elemento ha un lavoro).

**[cambia]** «Supporto» e «Zona pericolo» escono come titoli: il primo
raccoglieva cose senza relazione, il secondo è un allarme permanente su una
pagina che si apre per cambiare il tema. Il rosso di una riga sola basta.

### Barra in basso

Quella della home, **senza voce attiva**: Impostazioni non è nella barra.

## 4. Gli stati

| stato | cosa si vede |
|---|---|
| **caricamento** | la pagina arriva dal server già piena; solo i tre valori del budget, che si leggono nel browser (dipendono dal fuso), mostrano «…» al posto della cifra |
| **budget non letto** | i tre valori diventano «—», il campo è spento, e sotto il gruppo la frase aka «Non è stato possibile leggere il budget. Riprova.» |
| **conteggio categorie non letto** | il valore della riga Categorie dice «Non disponibile», mai «0» (#124) |
| **salvataggio fallito** (tema, lingua, valuta, limite) | sotto il gruppo, la frase aka del dizionario, e il valore torna quello di prima |
| **«Esci» non riuscito** | si resta nella pagina; sotto l'ultimo gruppo la frase aka dice la causa, il servizio che non risponde o la connessione che manca, e «Esci» si può ritoccare (#341) |
| **job fermo** | la riga d'avviso in cima (§3) |

## 5. Sul computer (1440 px)

- **Barra laterale** della home, con **Impostazioni** attiva. Niente freccia
  indietro: sul computer la pagina è di primo livello.
- **Due colonne**, allineate in alto, nel contenitore largo al massimo 1070
  (com'è oggi dalla #114: righe, non importi grandi, quindi ci stanno):
  - **a sinistra** chi sei e come vedi l'app: Account, Preferenze, Budget;
  - **a destra** cosa gestisci: Dati, Sicurezza, il gruppo finale e la
    versione.
- L'avviso del job, quando c'è, sta sopra le due colonne, a tutta larghezza.
- Le tendine sul computer si aprono come menu sotto la riga, non dal basso.

## 6. I dati del mockup

Gli stessi di home, Movimenti e Conti: novembre 2026, oggi è il 24.

- Profilo: Luca Bianchi, iniziali «LB», nessuna foto;
  luca.bianchi@esempio.it, accesso con email e password.
- Tema «Sistema», ora chiaro (nella tavola scura: «ora scuro»). Lingua
  Italiano, valuta Euro (€).
- Budget: spese variabili **€ 1.200** al mese (come in Movimenti), uscite
  fisse **€ 63,97** (gli abbonamenti della home), disponibile **€ 2.086,03**
  (= 2.150,00 − 63,97). L'azione «Usa il disponibile come limite: € 2.086,03»
  visibile.
- Categorie: 18. Blocco con PIN: Spento.
- Versione 0.1.0 (quella di `package.json`).

## 7. Le tavole da consegnare

| # | larghezza | tema | stato |
|---|---|---|---|
| 1 | telefono 414 | chiaro | i dati qui sopra, tutta la pagina |
| 2 | telefono 414 | scuro (*sumi*, D2) | come la 1 |
| 3 | telefono 414 | chiaro | account entrato con Google: Password «Gestita da Google» spenta; PIN Attivo; l'avviso «Automazioni ferme» in cima |
| 4 | telefono 414 | chiaro | inizio mese, il 2 dicembre: nessuna entrata, disponibile «− € 63,97» in aka con «Nessuna entrata registrata questo mese», nessuna azione sotto il gruppo; la spiegazione di «Uscite fisse» aperta |
| 5 | telefono 414 | chiaro | la tendina della valuta aperta, dal basso: in cima la frase sulla conversione, poi Euro (scelto), Dollaro, Sterlina, Franco, Yen |
| 6 | telefono 414 | chiaro | budget non letto (i «—», la frase aka) e Categorie «Non disponibile» |
| 7 | computer 1440 | chiaro | come la 1, in due colonne |
| 8 | computer 1440 | scuro | come la 7 |

## 8. Da controllare guardando le tavole

- Si trova ogni cosa scorrendo una volta, senza leggere: i titoli dei gruppi
  bastano.
- Nessun maiuscolo spaziato, nessuna icona in un quadratino.
- L'unico rosso è «Elimina il tuo account»; «Esci» non spaventa.
- Si distingue a colpo d'occhio una riga che apre una pagina («›»), una che
  apre una tendina («⌄») e un campo che si scrive (il limite).
- Il budget si legge come in Movimenti: «Spese variabili» è la stessa cosa
  nelle due pagine.
- Nessuna superficie di vetro e nessuna ombra sulla pagina, solo sulla barra.
- Sul computer le due colonne finiscono più o meno alla stessa altezza.

## 9. Cosa resta fuori

- **Le sottopagine** (profilo, email, password, blocco, categorie,
  ricorrenti, importa, esporta, elimina): usano i pezzi della v2 senza una
  scheda propria. Nel codice ne cambiano almeno i titoli, per D4: «Importa
  movimenti» e «Movimenti ricorrenti»; il titolo di `/impostazioni/elimina` è
  già un difetto aperto (#170).
- **Il menu del profilo** della home (tema, Impostazioni, Esci): ha la sua
  parte nella scheda della home.
- **I testi delle tendine** di lingua e valuta: si disegnano come il
  selettore del conto della home, con in più la frase della tavola 5.
- **Il movimento delle animazioni** (Fase 29).
- **Nel codice, non nel disegno**: «Blocco con PIN · Spento» vuole che la
  pagina distingua «spento» da «non so» (oggi legge un cookie, e la sua
  assenza vale «spento»: va bene, ma va scritto).
