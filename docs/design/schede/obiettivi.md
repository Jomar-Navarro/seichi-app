# Scheda — Obiettivi

> Fase 30 (#225), passo 3. Si incolla in Claude Design **dopo**
> `docs/design/zen-glass-v2.md`, che ha la precedenza su tutto ciò che qui non
> è detto. I rimandi «v2 §n» e «Dn» puntano a quel file. Il riferimento visivo
> sono i canvas approvati di home (A2), Movimenti, Conti e «Il computer»:
> stessi materiali, stessa riga, stessa lista.
> Il contenuto descritto è quello dell'app di oggi (2026-12-10); le differenze
> volute sono segnate **[cambia]**, e quelle che cambiano cosa fa l'app, non
> solo come appare, **[cambia cosa fa]**: si confermano guardando il mockup.
> Dove le strade sono due, la scheda le chiama **A** e **B** e chiede una
> tavola per ciascuna.
> Copre la pagina `/risparmi` (nell'app si chiama Obiettivi), il singolo
> obiettivo e il pannello che lo crea e lo modifica.
> **Mockup approvato da Jomar il 2026-12-10** (canvas «Seichi · Obiettivi
> (Fase 30)», 14 tavole), nella strada **A** del §3: il tocco apre la pagina
> dell'obiettivo (v2 D24).
> **Fatta nella 30h**: ogni **[cambia]** e **[cambia cosa fa]** è fatto; gli
> scostamenti voluti dal canvas sono in `docs/storia/fase-30h-obiettivi.md`.

---

## 1. A cosa serve

Un obiettivo è **una categoria di risparmio con un traguardo** (glossario di
`CLAUDE.md`): ogni versamento è un movimento di tipo risparmio con quella
categoria. La pagina si apre per tre ragioni, in quest'ordine di frequenza:

1. **Guardare a che punto è** ciascuno («quanto manca al Giappone?»).
2. **Ritrovare i versamenti** di un obiettivo («a ottobre l'ho messo?»).
3. **Gestire gli obiettivi**: crearne uno, cambiarne il traguardo o la data,
   eliminarlo.

Il gesto principale è **toccare un obiettivo** per aprirlo. Versare si fa dal
«+» della barra in basso, come ogni altro movimento.

## 2. Gli obiettivi, dall'alto in basso (telefono, 414 px)

### Intestazione

«Obiettivi», titolo di pagina (28/600, v2 §4), a sinistra. A destra un solo
comando (v2 §8): l'azione di testo **«Nuovo obiettivo»** con il «+» davanti,
16/500, nell'inchiostro principale, come «Nuovo conto» in Conti.

Sotto il titolo, in testo secondario da 14: **«46% dei traguardi»**.

- **[cambia]** Oggi «Nuovo» è una pastiglia con ombra, sul computer un bottone
  pieno, e il comando si ripete in fondo alla griglia come tessera
  tratteggiata. Diventa un'azione di testo, una volta sola, a ogni larghezza
  (v2 §14, lo stesso comando due volte).
- **[cambia]** Oggi sotto il titolo c'è «2 attivi · 1 completato», che la lista
  mostra già. Al suo posto va la percentuale che in home sta sotto «Risparmi»:
  quella riga porta qui, e oggi qui quel numero non si ritrova. È lo stesso
  numero, con le stesse parole. Senza nessun obiettivo con un traguardo la riga
  non c'è.

**Nessun vetro in questa pagina.** La cosa più importante è la lista, e un
totale in cima («€ 4.700 negli obiettivi») direbbe il falso: i versamenti si
sommano e non calano mai, quindi il corso già pagato conterebbe ancora come
denaro messo via. Dove sta il denaro lo dice Conti.

### La lista

**[cambia]** Oggi ogni obiettivo è una card di vetro con la sua ombra, l'icona
in un quadratino colorato e una matita nell'angolo. Diventano **righe di un
solo gruppo di pietra piatta** (D3, D12), divise da una linea sottile. Nessun
titolo di sezione: è la pagina stessa. Ordine: quello di oggi, i più recenti in
cima.

**La riga** è quella di «Risparmi» nella card «Messi da parte» della home, che
ha già la barra:

- a sinistra l'icona dell'obiettivo a 22, al tratto, in kin, senza pastiglia
  (D13);
- sulla prima linea il nome (16/500) e, a destra, quanto è stato messo via
  (16/500, cifre tabellari, neutro);
- sotto, la **barra kin** (D10) a tutta larghezza;
- sotto la barra, una linea da 12 in testo secondario: a sinistra «40% di
  € 3.000», a destra la scadenza, «agosto 2027», se c'è;
- tutta la riga apre l'obiettivo. Niente «›» e niente matita (v2 §14).

Casi:

- **[cambia]** **La stessa forma a ogni larghezza.** Oggi sul telefono il
  progresso è un anello e sul computer una barra con «mancano € 1.800»: due
  forme per un numero solo (v2 §14, D10).
- **Senza traguardo**: niente barra e niente percentuale, solo nome e importo.
  La scadenza, se c'è, sta da sola sulla linea sotto.
- **Senza scadenza**: non si scrive niente. **[cambia]** Oggi c'è «Nessuna
  scadenza».
- La percentuale si ferma a 99% finché il traguardo non è raggiunto davvero,
  come oggi.

### Raggiunti

Compare solo se esiste almeno un obiettivo raggiunto.

- Titolo di sezione **«Raggiunti»** (18/600). **[cambia]** Oggi è un'etichetta
  da 12, «Completati», mentre la card accanto dice «Raggiunto»: due parole per
  la stessa cosa. Ne resta una.
- Un secondo gruppo di pietra piatta con la stessa riga: la barra piena e,
  sotto, «Raggiunto il 14 ottobre 2026». È il giorno del versamento che ha
  superato il traguardo, non la scadenza.
- **[cambia]** Oggi la card è spenta: il testo scende sotto il contrasto di
  WCAG AA. La riga resta piena; la differenza la fanno il gruppo e le parole.

### Barra in basso

Quella della home, con **Obiettivi** attiva (D11).

## 3. Toccare un obiettivo: due strade

Oggi il tocco apre subito il pannello di modifica. Sul telefono **i versamenti
di un obiettivo non si vedono da nessuna parte di questa pagina**; sul computer,
da 1280, c'è la colonna «Versamenti recenti» (#261), di tutti gli obiettivi
insieme.

### A, consigliata · l'obiettivo ha la sua pagina

**[cambia cosa fa]** Il tocco apre una pagina di secondo livello, gemella del
conto (`/conti/[id]`): è la seconda ragione per cui si viene qui, e oggi non ha
risposta.

- **Intestazione**: la freccia indietro, il nome dell'obiettivo come titolo di
  pagina, a destra l'azione di testo **«Modifica»**, che apre il pannello (§4).
  Il titolo **va a capo** invece di troncarsi: fra la freccia e «Modifica»
  «Viaggio in Giappone» non ci sta, ed è il nome di ciò che si è aperto.
- **Il vetro della pagina** (D12, raggio 28):
  - l'etichetta **«Risparmiato»** (14, testo secondario); toccandola si apre la
    frase (D5): «La somma dei versamenti a questo obiettivo.»;
  - la cifra protagonista, 40/44 a 600, centesimi ridotti, neutra;
  - la barra kin a tutta larghezza;
  - sotto, una linea da 14 in testo secondario: a sinistra «40% di € 3.000», a
    destra «mancano € 1.800»;
  - in fondo, «Scadenza: agosto 2027», se c'è. Per un obiettivo raggiunto, al
    posto di «mancano» e della scadenza c'è «Raggiunto il 14 ottobre 2026».
    Senza traguardo restano l'etichetta e la cifra.
- **I versamenti**: titolo di sezione **«Versamenti»**, un gruppo di pietra
  piatta, i più recenti in cima, «Carica altri» in fondo se sono tanti. La riga
  ha una differenza dalla lista di Movimenti, e questa è la ragione: lì il
  titolo è la categoria, che qui sarebbe lo stesso nome ripetuto a ogni riga.
  - Il titolo è **il giorno**, «20 novembre» (con l'anno, se non è quello in
    corso); senza titoli di gruppo, perché di solito c'è un versamento al mese.
  - Il sottotitolo è la strada del denaro: «Conto corrente → Conto risparmio»,
    o il solo conto di partenza; se c'è una nota, la nota.
  - Nessuna icona: sarebbe la stessa per tutte.
  - L'importo ha il segno e l'inchiostro di Movimenti: «− € 150,00» in kin.
  - Il tocco apre il movimento.

### B · il pannello subito, i versamenti in fondo

Il tocco apre il pannello di modifica, come oggi. Sotto la lista, anche sul
telefono, la sezione **«Versamenti recenti»**: gli ultimi cinque di tutti gli
obiettivi, con il nome come titolo e «20 nov → Conto risparmio» come
sottotitolo (le righe approvate nella #261, con il mese abbreviato: per intero il
conto si tronca).

Costa meno e non aggiunge pagine, ma i versamenti di **un** obiettivo restano da
cercare in Movimenti, e un tocco per guardare apre un modulo per modificare.

## 4. Il pannello dell'obiettivo

Lo aprono «Nuovo obiettivo» e «Modifica» (in B, la riga). È un pannello della
v2 §8: dal basso sul telefono, centrato sul computer; il titolo in alto a
sinistra («Nuovo obiettivo» o «Modifica obiettivo»), la «×» in alto a destra.

I campi, dall'alto:

1. **Nome**: segnaposto «Es. Viaggio in Giappone».
2. **Traguardo**, facoltativo: il campo dell'importo, con il simbolo della
   valuta a sinistra.
3. **Scadenza**, facoltativa: il campo della data, lo stesso del pannello del
   movimento, con «×» per toglierla.
4. **Icona**: le otto di oggi (aereo, auto, casa, cuore, tocco da laureato,
   scudo, stella, freccia che sale) in una griglia 4×2, al tratto, a 22,
   bersaglio 44. Quella scelta ha il fondo della voce scelta e l'anello più
   deciso, come un chip attivo, **senza colore**.

- **[cambia]** Le etichette oggi sono «Nome obiettivo», «Importo obiettivo
  (opzionale)» e «Data obiettivo (opzionale)». Diventano le parole che la pagina
  usa poi: nome, traguardo, scadenza.

In fondo, il bottone principale: **«Crea obiettivo»** o **«Salva modifiche»**,
che diventa «Salvataggio…» mentre scrive.

**Eliminare** (solo in modifica): sotto il bottone, separata da 24, la riga di
comando **«Elimina obiettivo»** nell'**inchiostro aka**, con la sua icona. È
rossa perché toglie davvero dei dati: con l'obiettivo se ne vanno i suoi
versamenti. Al primo tocco diventa «Conferma eliminazione» e sotto compare la
frase di oggi: «Verranno cancellati anche 8 versamenti, per € 1.200,00 in tutto:
i saldi dei conti tornano come se non fossero mai stati fatti.» e, se c'è una
regola ricorrente, «Verrà eliminata anche la regola ricorrente che lo
alimenta.»

Un salvataggio o un'eliminazione che falliscono lo dicono nel pannello,
nell'inchiostro aka.

## 5. Gli stati

| stato | cosa si vede |
|---|---|
| **caricamento** | lo scheletro nelle forme vere: titolo e gruppo con tre righe vuote, barra compresa. **[cambia]** Oggi non c'è: la pagina di prima resta ferma finché la nuova non è pronta |
| **errore di lettura** | il titolo resta; sotto, «Non è stato possibile caricare gli obiettivi.» e il bottone secondario «Riprova» (`LoadError`). **[cambia]** Oggi è una riga grigia senza titolo e senza via d'uscita |
| **nessun obiettivo** | un gruppo di pietra piatta con «Nessun obiettivo ancora», la frase «Dai un nome e un traguardo a ciò per cui metti via dei soldi.» e il bottone secondario compatto «Nuovo obiettivo». In questo stato il comando dell'intestazione non c'è: sarebbe due volte |
| **tutti raggiunti** | solo il gruppo «Raggiunti», con il suo titolo |
| **nessun versamento** (l'obiettivo, A) | il vetro con € 0,00 e la barra vuota; al posto della lista «Ancora nessun versamento» e il bottone secondario compatto «Nuovo movimento» |
| **obiettivo non trovato** (A, un link vecchio) | il titolo «Obiettivi» con la freccia indietro e la frase «Obiettivo non trovato.» |

## 6. Sul computer (1440 px)

**Barra laterale** della home, con **Obiettivi** attiva.

- **Con A**, da 1280 la pagina è **elenco e dettaglio**, come Conti (D21):
  - a sinistra, larga **400**, la pagina del telefono con le sue righe; quella
    aperta ha il fondo della voce attiva;
  - a destra l'obiettivo aperto, senza freccia indietro. Finché non se ne tocca
    uno, a destra ci sono i **«Versamenti recenti»** di tutti gli obiettivi: la
    colonna che Jomar ha scelto nella #261 resta, ed è la pagina di partenza.
  - **[cambia]** Esce la griglia di card approvata con la #261: era la risposta
    a una pagina fatta di card, e con la lista non serve più. I versamenti
    recenti restano.
- **Con B** resta la disposizione della #261: gli obiettivi a sinistra, i
  versamenti recenti in una colonna da 360 a destra, con la lista al posto
  della griglia.
- Fra 1024 e 1279, in entrambe, la pagina del telefono in una colonna da 640.

## 7. I dati del mockup

Gli stessi delle altre schede: novembre 2026, oggi è il 24. Tutti i versamenti
vanno da Conto corrente a Conto risparmio.

| obiettivo | icona | messo via | traguardo | scadenza |
|---|---|---|---|---|
| Viaggio in Giappone | aereo | € 1.200 | € 3.000 (40%) | agosto 2027 |
| Fondo emergenza | scudo | € 2.500 | € 5.000 (50%) | nessuna |
| Bici nuova | stella | € 320 | € 900 (36%) | aprile 2027 |
| Regali di Natale | cuore | € 80 | € 400 (20%) | dicembre 2026 |
| Corso di giapponese | tocco | € 600 | € 600 | raggiunto il 14 ottobre 2026 |

- **«47% dei traguardi»** con tutti e cinque (4.700 di 9.900). Il canvas della
  home dice **46%** perché lì gli obiettivi sono i primi due (3.700 di 8.000).
- **Versamenti di Viaggio in Giappone**: € 150,00 il 20 di ogni mese, da aprile
  a novembre (8 × 150 = 1.200).
- **Versamenti recenti**: 20 novembre Viaggio in Giappone 150,00 · 28 ottobre
  Fondo emergenza 250,00 · 20 ottobre Viaggio in Giappone 150,00 · 14 ottobre
  Corso di giapponese 100,00 · 2 ottobre Bici nuova 120,00. A novembre c'è solo
  il primo: in home «Risparmi» dice € 150,00.

## 8. Le tavole da consegnare

| # | pagina | larghezza | tema | stato |
|---|---|---|---|---|
| 1 | Obiettivi | telefono 414 | chiaro | i cinque obiettivi, con «Raggiunti» |
| 2 | Obiettivi | telefono 414 | scuro (*sumi*, D2) | come la 1 |
| 3 | l'obiettivo, **A** | telefono 414 | chiaro | Viaggio in Giappone, con i suoi versamenti |
| 4 | l'obiettivo, **A** | telefono 414 | scuro | Corso di giapponese, raggiunto: sei versamenti da € 100,00, il 14 di ogni mese da maggio a ottobre |
| 5 | Obiettivi, **B** | telefono 414 | chiaro | la lista e, sotto, «Versamenti recenti» |
| 6 | pannello | telefono 414 | chiaro | «Modifica obiettivo» su Viaggio in Giappone, al passo «Conferma eliminazione» |
| 7 | pannello | telefono 414 | chiaro | «Nuovo obiettivo» vuoto |
| 8 | Obiettivi | telefono 414 | chiaro | due soli obiettivi: Viaggio in Giappone e «Imprevisti», € 60 senza traguardo né scadenza; «40% dei traguardi» |
| 9 | Obiettivi | telefono 414 | chiaro | nessun obiettivo |
| 10 | Obiettivi | telefono 414 | chiaro | errore di lettura |
| 11 | Obiettivi, **A** | computer 1440 | chiaro | a sinistra la lista, a destra «Versamenti recenti» |
| 12 | Obiettivi, **A** | computer 1440 | scuro | a destra Viaggio in Giappone, con la sua riga attiva a sinistra |
| 13 | Obiettivi, **B** | computer 1440 | chiaro | la lista larga e la colonna da 360 |
| 14 | Obiettivi | telefono 414 | chiaro | caricamento |

## 9. Da controllare guardando le tavole

- A che punto è ogni obiettivo si legge in un secondo, senza toccare.
- La riga con la barra è la stessa di «Risparmi» in home e somiglia a quella
  del budget in Movimenti.
- Un nome lungo («Ristrutturazione del bagno») e un importo a quattro cifre
  stanno sulla stessa linea a 414 px: si accorcia il nome, mai l'importo.
- Le barre sono tutte kin e tutte lunghe uguali: si confrontano fra loro a
  colpo d'occhio.
- **Il «−» di un versamento dentro l'obiettivo** si legge come «uscito dal
  conto» e non come «l'obiettivo è calato». Se confonde, dentro l'obiettivo il
  segno diventa «+», come un trasferimento guardato dal conto che lo riceve.
- Nessun quadratino colorato, nessun anello, nessuna card per riga.
- L'unico rosso è «Elimina obiettivo».
- Sul computer la pagina non è vuota nemmeno con due obiettivi.

## 10. Cosa resta fuori

- **Prelevare da un obiettivo**: oggi si fa eliminando un versamento. Un
  prelievo vero è un tipo di movimento nuovo, non una rifinitura.
- **«Versa» dentro l'obiettivo**, che aprirebbe il pannello del movimento già
  su Risparmio e su quell'obiettivo: comodo, ma è una funzione nuova.
- **Quanto mettere via al mese** per arrivare in tempo: Seichi non prevede e
  non consiglia (v2 §1).
- **Le icone**: il selettore generale è della #147; la griglia di questa scheda
  resta compatibile.
- Le animazioni (Fase 29).
- Nel codice, non nel disegno:
  - la percentuale dei traguardi si calcola oggi dentro la home: passa in
    `lib/totals.ts`, e le due pagine la leggono da lì;
  - i gestori del pannello hanno `try` e `finally` senza `catch`
    (`react.md`): un'eccezione oggi non dice niente;
  - con A la rotta è `/risparmi/[id]`, con lo stesso layout di Conti
    (`WideOnly`, la lista montata solo dove si vede).
