# Scheda — Investimenti

> Fase 30 (#225), passo 3. Si incolla in Claude Design **dopo**
> `docs/design/zen-glass-v2.md`, che ha la precedenza su tutto ciò che qui non
> è detto. I rimandi «v2 §n» e «Dn» puntano a quel file. Il riferimento visivo
> sono i canvas approvati di home (A2), Movimenti, Conti e «Il computer»:
> stessi materiali, stessa riga, stessa lista.
> Il contenuto descritto è quello dell'app di oggi (2026-12-10); le differenze
> volute sono segnate **[cambia]**, e quelle che cambiano cosa fa l'app, non
> solo come appare, **[cambia cosa fa]**: si confermano guardando il mockup.
> Copre la pagina `/investimenti`.
> **Mockup approvato da Jomar il 2026-12-10** (canvas «Seichi · Investimenti
> (Fase 30)», 9 tavole): la variazione esce (v2 D25), «Acquisti e vendite»
> entra, «Per tipologia» resta.

---

## 1. A cosa serve

Investimenti dice **quanto hai versato e dove**. Non dice quanto vale: Seichi
non ha quotazioni, e nessuna parola della pagina deve farlo credere (mai
«valore», mai «rendimento», mai «portafoglio»). Si apre per tre ragioni, in
quest'ordine di frequenza:

1. **Guardare il capitale versato**, il totale.
2. **Vedere come è diviso** fra le posizioni.
3. **Controllare gli ultimi acquisti e le ultime vendite.**

Una **posizione** è una categoria di tipo investimento: «ETF», «BTP Italia».
Il capitale di una posizione è la somma dei suoi acquisti meno le sue vendite.

È una pagina di lettura: nessun comando suo. Un acquisto si registra dal «+»,
come ogni altro movimento. Sul telefono ci si arriva dalla riga «Investimenti»
della home (D11), sul computer dalla barra laterale.

## 2. La pagina, dall'alto in basso (telefono, 414 px)

### Intestazione

La freccia indietro, che porta in home, e «Investimenti», titolo di pagina
(28/600). Nessun comando a destra.

- **[cambia]** Oggi la freccia non c'è: la pagina non è più nella barra in basso
  (D11), quindi è di secondo livello (v2 §8).
- **[cambia]** Oggi sotto il titolo c'è «4 posizioni attive · 3 tipologie»:
  esce, perché le posizioni sono l'elenco qui sotto.

Sotto, il **selettore del conto**: il chip della home, «Tutti i conti ⌄», nella
sua riga. Filtra tutta la pagina, e arriva già sul conto scelto in home.

### Il capitale versato

**L'unico vetro della pagina** (D12): raggio 28, il riflesso in alto, l'unica
ombra.

- L'etichetta **«Capitale versato»** (14/400, testo secondario); toccandola si
  apre sotto la frase (D5): «Gli acquisti meno le vendite: non il valore di
  mercato, che Seichi non conosce.»
  **[cambia]** Oggi l'etichetta è in maiuscolo spaziato (v2 §4) e la spiegazione
  non c'è.
- La cifra protagonista, 40/44 a 600, centesimi ridotti, **neutra**.
  **[cambia]** Oggi sul computer la card è tinta di blu.
- Sotto, una riga da 14 in testo secondario: **«Acquisti di questo mese
  € 300,00»**. Senza acquisti nel mese la riga non c'è.
  **[cambia cosa fa]** È il numero della riga «Investimenti» della home, che
  porta qui e che oggi qui non si ritrova.

**[cambia cosa fa]** Esce la variazione, «↑ 12,3% rispetto allo stesso periodo
del mese scorso». Tre ragioni:

- **si legge sul numero sbagliato.** Sta sotto il capitale, quindi pare che sia
  cresciuto il capitale; in realtà confronta i versamenti di questo mese con
  quelli del mese scorso;
- chi versa la stessa cifra ogni mese, il caso più comune, legge «↑ 0%» per
  sempre (v2 §5);
- il confronto fra periodi sta in Analisi (v2 §5).

### Le posizioni

Titolo di sezione **«Posizioni»** (18/600), sotto un gruppo di pietra piatta
(D12), le righe divise da una linea sottile. Ordine: il capitale, dal più
grande.

**[cambia]** Oggi sono due cose: una ciambella «Composizione» con **sei accenti
a rotazione** e il totale ripetuto al centro, e sotto una card per posizione.
L'arcobaleno inventa una differenza di natura fra posizioni che sono tutte
investimenti (v2 §9), e verde, rosso e oro nell'app vogliono già dire entrate,
spese e risparmi. Restano **le righe, con la loro parte disegnata sotto**: il
nome è accanto alla sua fetta, e la ciambella non serve più.

**La riga** ha la forma di «Risparmi» nella card «Messi da parte» della home:

- a sinistra l'icona della categoria a 22, al tratto, in ao, senza pastiglia
  (D13);
- sulla prima linea il nome (16/500) e, a destra, il capitale (16/500, cifre
  tabellari, neutro);
- sotto, la **barra ao** (D10). La barra intera è il totale delle posizioni,
  non la posizione più grande: metà barra vuol dire metà del capitale;
- sotto la barra, una linea da 12 in testo secondario: a sinistra «50%», a
  destra la tipologia («ETF», «Obbligazioni») **solo se è nota ed è una sola**.

Le righe non si toccano, come oggi (§7).

Casi:

- **Una posizione sola**: niente barra e niente percentuale. Un grafico del 100%
  non dice niente (v2 §9). **[cambia]** Oggi c'è «Investito · 100%».
- **Tipologia sconosciuta**: non si scrive niente. **[cambia]** Oggi c'è il
  cartellino «Altro», su ogni posizione registrata a mano: la tipologia la
  scrive solo l'import, e «non si sa» non è un tipo.
- **Posizione negativa** (hai venduto per più di quanto avevi versato): il
  capitale col «−», niente barra e niente percentuale, e sotto, da 12, la frase
  «Hai venduto per più di quanto hai versato: la differenza è guadagno.» Resta
  in fondo all'elenco.
- **Senza categoria**: una riga come le altre, con un punto al posto
  dell'icona.

### Per tipologia

Compare solo se le tipologie sono almeno due, come oggi.

Titolo di sezione **«Per tipologia»** e un gruppo di pietra piatta con la stessa
riga, **senza icona**: il nome (ETF, Azioni, Obbligazioni, Crypto, Altro), il
capitale, la barra ao, la percentuale.

- **[cambia]** Oggi ogni tipologia ha un suo colore, preso dagli accenti degli
  altri tipi di movimento. Diventano tutte ao.
- È un'altra divisione dello stesso capitale: due titoli diversi, mai
  «Composizione» per entrambe.

### Acquisti e vendite

**[cambia cosa fa]** Una sezione nuova, gemella di «Versamenti recenti» in
Obiettivi: gli ultimi cinque movimenti di tipo investimento e disinvestimento.
Risponde alla terza domanda del §1, che oggi manda in Movimenti a cercare con i
filtri, e sul computer riempie una pagina che con una posizione sola è quasi
vuota.

- Titolo di sezione **«Acquisti e vendite»**, un gruppo di pietra piatta.
- La riga di Movimenti: l'icona della categoria in ao, il nome della posizione
  come titolo, «21 nov · PAC mensile» come sottotitolo (il giorno col mese
  abbreviato, come in «Versamenti recenti», poi la nota, o il conto se la nota
  non c'è), l'importo col segno di Movimenti:
  «− € 300,00» un acquisto, «+ € 120,00» una vendita. Il tocco apre il
  movimento.

### Barra in basso

Quella della home, senza nessuna voce attiva.

## 3. Gli stati

| stato | cosa si vede |
|---|---|
| **caricamento** | lo scheletro nelle forme vere: titolo, chip, il vetro con un blocco al posto della cifra, un gruppo con tre righe vuote. **[cambia]** Oggi non c'è |
| **errore di lettura** | il titolo resta; sotto, «Non è stato possibile caricare gli investimenti.» e «Riprova» (`LoadError`) |
| **errore degli acquisti** | solo la sezione «Acquisti e vendite» dice «Non è stato possibile caricare gli acquisti.» con «Riprova»; il resto della pagina resta |
| **nessun investimento** | titolo e chip del conto; un gruppo di pietra piatta con «Nessun investimento ancora», la frase «Registra un movimento di tipo Investimento: qui vedrai quanto hai versato e dove.» e il bottone secondario compatto «Nuovo movimento». Niente vetro con € 0,00. **[cambia]** Oggi non c'è un comando, e la frase parla di «portafoglio» |
| **nessun investimento su questo conto** | come sopra, con «Nessun investimento su questo conto». **[cambia]** Oggi dice «Nessun investimento ancora» anche a chi ne ha su un altro conto |

## 4. Sul computer (1440 px)

Stessi pezzi, più colonne. Il contenitore è quello della #261 (D22).

- **Barra laterale** della home, con **Investimenti** attiva.
- **Intestazione** su una riga: il titolo, senza freccia indietro (la pagina è
  nella barra laterale), e il chip del conto.
- Da 1280 due colonne: **a sinistra** il vetro, le posizioni e le tipologie;
  **a destra**, larga 400, «Acquisti e vendite».
  **[cambia]** Oggi a sinistra stanno il capitale e la ciambella, a destra gli
  elenchi. Senza la ciambella la colonna di sinistra resterebbe con il solo
  vetro.
- Fra 1024 e 1279 una colonna, come sul telefono.

## 5. I dati del mockup

Gli stessi delle altre schede: novembre 2026, oggi è il 24, tutti i conti. Ci
sono due gruppi di dati, perché la pagina cambia molto fra l'uno e l'altro.

**Una posizione**, i dati del canvas «Il computer»: ETF, € 300,00 il 21 di ogni
mese da giugno a novembre → **capitale versato € 1.800,00**, acquisti di questo
mese € 300,00. Gli ultimi cinque acquisti: 21 novembre, 21 ottobre, 21 settembre,
21 agosto, 21 luglio, tutti «PAC mensile», − € 300,00.

**Quattro posizioni**: ai € 1.800,00 di ETF si aggiungono tre acquisti di inizio
anno → **capitale versato € 3.600,00**.

| posizione | tipologia | capitale | parte |
|---|---|---|---|
| ETF | ETF | € 1.800,00 | 50% |
| BTP Italia | Obbligazioni | € 900,00 | 25% |
| ETF emergenti | ETF | € 600,00 | 17% |
| Bitcoin | Crypto | € 300,00 | 8% |

Per tipologia: ETF € 2.400,00 (67%) · Obbligazioni € 900,00 (25%) · Crypto
€ 300,00 (8%). Gli acquisti recenti restano gli stessi cinque.

## 6. Le tavole da consegnare

| # | larghezza | tema | stato |
|---|---|---|---|
| 1 | telefono 414 | chiaro | quattro posizioni |
| 2 | telefono 414 | scuro (*sumi*, D2) | come la 1 |
| 3 | telefono 414 | chiaro | una posizione |
| 4 | telefono 414 | chiaro | come la 1, con la spiegazione aperta sotto «Capitale versato» (D5) |
| 5 | telefono 414 | chiaro | una quinta posizione negativa, «Azioni», − € 120,00: capitale versato € 3.480,00, le percentuali delle altre quattro non cambiano; in «Per tipologia» una quarta riga, Azioni − € 120,00, senza barra |
| 6 | telefono 414 | chiaro | nessun investimento |
| 7 | computer 1440 | chiaro | quattro posizioni |
| 8 | computer 1440 | scuro | una posizione |
| 9 | telefono 414 | chiaro | caricamento |

### Da controllare guardandole

- Nessuna parola e nessun colore fanno pensare a un guadagno o a una perdita di
  mercato. Fa eccezione la frase della posizione negativa (tavola 5): lì il
  denaro è rientrato davvero.
- Quale posizione pesa di più si vede prima di leggere le percentuali.
- Le due sezioni con le barre non sembrano la stessa ripetuta: se con quattro
  posizioni «Per tipologia» pare un doppione, si discute se tenerla.
- La riga con la barra è la stessa di Obiettivi e della home: cambia solo
  l'accento.
- Un solo accento, ao, in tutta la pagina.
- Con una posizione sola (tavole 3 e 8) la pagina non sembra rotta né vuota.

## 7. Cosa resta fuori

- **Le quotazioni** e tutto ciò che ne segue: valore, rendimento, guadagno.
- **La pagina di una posizione**, con i suoi acquisti e le sue vendite. Se in
  Obiettivi vince la strada A è la stessa pagina senza traguardo, e può essere
  un pezzo dopo questo.
- **Scegliere la tipologia a mano** nel pannello del movimento: oggi la scrive
  solo l'import.
- Le animazioni (Fase 29).
- Nel codice, non nel disegno:
  - «Acquisti di questo mese» è `investimentiMese` della home, cioè i soli
    acquisti. Non è il contributo netto con cui oggi si calcola la variazione,
    che toglie le vendite: i due numeri divergono nel mese in cui si vende;
  - posizioni e tipologie tengono due denominatori diversi, calcolati sulle
    sole parti positive (`numeri.md`);
  - «Acquisti e vendite» e «Versamenti recenti» sono lo stesso componente
    (`RecentMovements`, che era `RecentDeposits`), con un altro filtro.
