# Scheda — Analisi

> Fase 30 (#225), passo 3. Si incolla in Claude Design **dopo**
> `docs/design/zen-glass-v2.md`, che ha la precedenza su tutto ciò che qui non
> è detto. I rimandi «v2 §n» e «Dn» puntano a quel file. Il riferimento visivo
> sono i canvas approvati di home (A2), Movimenti, Conti e «Il computer»:
> stessi materiali, stessa riga, stesso vetro del flusso.
> Il contenuto descritto è quello dell'app di oggi (2026-12-10); le differenze
> volute sono segnate **[cambia]**, e quelle che cambiano cosa fa l'app, non
> solo come appare, **[cambia cosa fa]**: si confermano guardando il mockup.
> Dove le strade sono due, la scheda le chiama **A** e **B** e chiede una
> tavola per ciascuna.
> Copre la pagina `/analisi`. Il report stampabile (`/analisi/report`) resta
> fuori: è una pagina per la carta.
> **Mockup approvato da Jomar il 2026-12-10** (canvas «Seichi · Analisi
> (Fase 30)», 12 tavole), nella strada **A** di tutte e tre le scelte: il
> confronto in denaro (v2 D25), le colonne (D26), le righe con la barra (D23).

---

## 1. A cosa serve

La home dice com'è il mese; Analisi dice **come va rispetto a prima** (v2 §5). È
l'unica pagina con i grafici. Si apre per tre ragioni, in quest'ordine di
frequenza:

1. **Confrontare il periodo con quello prima** («sto spendendo più di
   ottobre?»).
2. **Vedere l'andamento** di entrate e uscite.
3. **Vedere dove vanno le spese**, per categoria.

Il gesto principale è **cambiare periodo**. Sul telefono ci si arriva dalla card
«Analisi» della home (D11), sul computer dalla barra laterale.

## 2. La pagina, dall'alto in basso (telefono, 414 px)

### Intestazione

La freccia indietro, che porta in home; «Analisi», titolo di pagina (28/600); a
destra un solo comando (v2 §8), l'azione di testo **«Report»**, 16/500, che apre
il report stampabile dello stesso periodo e dello stesso conto.

- **[cambia]** Oggi a destra del titolo c'è il periodo («Novembre 2026»), che
  passa nell'etichetta del flusso, e «Report stampabile» sta sotto, accanto al
  conto, con un'icona e un testo da 12,5.

Sotto, due righe di chip:

1. il **selettore del conto**, il chip della home, «Tutti i conti ⌄». Sta da
   solo, perché un filtro ricordato deve restare sempre a schermo;
2. il **periodo**: quattro chip (v2 §8), **Settimana, Mese, Anno, Tutto**, uno
   solo attivo, «Mese» all'apertura. Ci stanno tutti senza scorrere.
   **[cambia]** Oggi è una barra a segmenti che esiste solo qui. Non diventa una
   tendina come in Movimenti: lì il periodo è un filtro fra quattro, qui è il
   gesto principale, e deve costare un tocco.

### Il flusso

**L'unico vetro della pagina** (D12), ed è **lo stesso pezzo della home**, senza
il saldo:

- l'etichetta **«Flusso · novembre 2026»** (14, testo secondario). Con gli altri
  periodi: «Flusso · ultimi 7 giorni», «Flusso · 2026», «Flusso · tutto lo
  storico»;
- la cifra, qui protagonista: 40/44 a 600, centesimi ridotti, con il segno e
  **il colore del segno**, midori se positivo e aka se negativo.
  **[cambia]** Oggi qui è neutra, e in home lo stesso numero è colorato;
- il **confronto**, una riga da 14 in testo secondario, sotto la cifra;
- sotto, **le sue parti in riga** (D14), come in home: Entrate «+ 2.150,00»,
  Spese «− 742,35», Abbonamenti «− 63,97», ciascuna con il pallino del tipo.
  **[cambia]** Oggi qui non ci sono: il flusso compare senza dire da dove
  viene.
  **[cambia cosa fa]** Ogni parte apre Movimenti filtrato su quel tipo e su quel
  periodo, come in home. Serve che Movimenti sappia filtrare «Quest'anno», che
  oggi non ha, e che i suoi «7 giorni» siano gli stessi di qui (§7).

**Il confronto**, due strade:

- **A, consigliata** · **in denaro**: «+ € 333,68 rispetto allo stesso periodo
  del mese scorso». **[cambia cosa fa]** Una percentuale sul flusso inganna,
  perché il flusso passa per lo zero: con i dati del §5 la settimana direbbe
  «↑ 188%», e con un mese scorso a zero oggi il confronto sparisce. La differenza
  in denaro si legge sempre, e si controlla a mente.
- **B** · **in percentuale**, come oggi: «↑ 33% rispetto allo stesso periodo del
  mese scorso». Una variazione nulla non ha freccia: «0%» (v2 §5).

In entrambe:

- le frasi sono quelle di oggi: «rispetto ai 7 giorni prima», «rispetto allo
  stesso periodo del mese scorso», «rispetto allo stesso periodo dell'anno
  scorso». Mese e anno si confrontano a parità di giorni (#121);
- il confronto è **sempre neutro**. **[cambia]** Oggi sulla settimana è verde o
  rosso, su mese e anno neutro: la stessa riga cambia aspetto a seconda del
  chip;
- su «Tutto» la riga non c'è; nel primo mese di uso dice «Il tuo primo mese».
  **[cambia]** Oggi «— primo mese».

### Entrate e uscite

Titolo di sezione **«Entrate e uscite»** (18/600) e, accanto, in testo secondario
da 14, che cosa è ogni colonna: **«ultimi sei mesi»**, o «giorno per giorno»,
«mese per mese», «anno per anno» con gli altri periodi.

**[cambia]** Oggi non lo dice niente: con «Mese» la cifra in cima è di un mese e
il grafico sotto ne mostra sei.

Il grafico sta in un gruppo di pietra piatta (D12).

- **[cambia]** Oggi sono due aree con una sfumatura e **nessuna scala**: senza
  toccare non si sa quanto valgono (v2 §9).
- **In cima al riquadro, la riga di lettura**: «Novembre», poi «Entrate
  € 2.150,00» e «Uscite € 806,32», ciascuna con il suo pallino. Fa da legenda e
  dice i valori. All'apertura descrive l'ultimo periodo; toccando un altro
  periodo (sul computer, passandoci sopra) descrive quello.
  **[cambia]** Sostituisce il riquadro che oggi galleggia sopra il grafico e
  copre proprio ciò che si guarda.
- **La scala**: due o tre valori tondi («0», «1.000», «2.000»), da 12 in testo
  secondario, con una linea appena accennata. Sotto, i nomi dei periodi.
- Entrate in midori, uscite in aka, nei due temi. **Il colore non basta**: per
  chi non distingue il rosso dal verde i due accenti sono quasi lo stesso
  (ΔE 3,2 sul chiaro e 1,8 sullo scuro, dove la soglia è 8). Quindi l'ordine è
  fisso, entrate a sinistra e uscite a destra, nelle colonne e nella riga di
  lettura.
- **Uno zero tiene il suo posto**: una stanghetta neutra da 2 sulla linea dello
  zero, come il mese a zero della home. Senza, una colonna sola non direbbe se è
  un'entrata o un'uscita.
- Alto 220 sul telefono.

La forma, due strade:

- **A, consigliata** · **due colonne sottili affiancate** per periodo, come le
  barre della home. Ogni periodo è un totale chiuso, e una colonna è la forma di
  un totale. Regge tutti e quattro i periodi: una settimana con sei giorni senza
  entrate, e «Tutto» con un anno solo.
- **B** · **due linee** a tratto sottile, senza sfumature, con un punto per
  periodo, pieno per le entrate e vuoto per le uscite (il colore non basta
  nemmeno qui). Si vede meglio la tendenza, ma con un anno solo è un punto, e fra
  un giorno e l'altro disegna una salita che non c'è stata.

Il periodo che si sta leggendo si riconosce: il suo nome a 500 nell'inchiostro
principale e un fondo leggero dietro la colonna, quello del chip attivo, raggio
12. Con un periodo solo il fondo non c'è: non c'è una scelta da indicare.

### Spese per categoria

Titolo di sezione **«Spese per categoria»**, un gruppo di pietra piatta. Solo le
**spese**: la loro somma è la parte «Spese» scritta nel vetro. Gli abbonamenti
non ci sono.

**[cambia]** Oggi è una ciambella con sei sfumature che si ripetono dalla settima
categoria in poi, «SPESE» al centro in maiuscolo da 9,5 e, accanto, i nomi con la
sola percentuale: **quanto hai speso in una categoria non c'è scritto da nessuna
parte**. Due strade:

- **A, consigliata** · **righe con la loro parte**, la stessa riga di Obiettivi,
  Investimenti e della home: l'icona della categoria a 22 in aka, il nome e
  l'importo a 16/500, la **barra aka** (la barra intera è il totale delle spese),
  e sotto, da 12, «36%». Le prime cinque, in ordine di importo, poi l'azione di
  testo **«Mostra tutte le categorie»**, che apre il resto nello stesso gruppo,
  come i budget in Movimenti: sta sotto il gruppo e sparisce una volta aperto.
  Con una categoria sola niente barra e niente percentuale, come in
  Investimenti.
  Non serve nessuna sfumatura, ogni nome sta sulla sua parte, e non serve
  nemmeno «Altro», che si confonderebbe con una categoria chiamata così.
- **B** · **la ciambella, come la vuole la v2 §9**: cinque gradini di aka ben
  distanti più «Altro», niente al centro, e accanto a ogni voce il nome,
  l'importo e la percentuale.

Le righe non si toccano (§7). Le spese senza categoria hanno una riga loro,
«Senza categoria», come oggi.

### Uscite fisse di questo mese

Un gruppo di pietra piatta con una riga sola, che è una porta su Ricorrenti, come
le righe di «Messi da parte» in home:

- l'icona delle ricorrenze a 22 in murasaki, senza pastiglia;
- «Uscite fisse di questo mese» (16/500) e, a destra, «€ 63,97»;
- sotto, a tutta larghezza (accanto all'importo si tronca), da 14 in testo
  secondario, «Abbonamenti e pagamenti pianificati»; con un conto scelto, «Su
  tutti i conti».

Parla sempre del mese in corso, qualunque periodo sia scelto: per questo lo dice
nel titolo. Se è zero, o se non si legge, la riga non c'è, come oggi.

**[cambia]** Oggi è una tessera viola con l'icona in un quadratino e una freccia
«↗» nell'angolo.

### Barra in basso

Quella della home, senza nessuna voce attiva.

## 3. Gli stati

| stato | cosa si vede |
|---|---|
| **caricamento** | lo scheletro nelle forme vere: titolo, chip, vetro, il riquadro del grafico vuoto, tre righe. **[cambia]** Oggi non c'è |
| **cambio di periodo** | il chip nuovo è attivo subito; i numeri di prima restano, attenuati, finché arrivano i nuovi. La pagina non salta. **[cambia]** Oggi il chip si accende solo quando la pagina è arrivata, e il tocco sembra perso |
| **errore di lettura** | titolo e chip del periodo restano; sotto, «Non è stato possibile caricare le analisi.» e «Riprova» (`LoadError`). **[cambia]** Oggi l'errore prende tutta la pagina e sparisce anche il titolo |
| **nessuna spesa nel periodo** | nel gruppo delle categorie, in testo secondario, la frase di oggi: «Nessuna spesa questa settimana» |
| **nessun movimento nel periodo** | il flusso è «€ 0,00», neutro e senza segno; le parti a zero; il grafico con la scala e le sole stanghette dello zero |

## 4. Sul computer (1440 px)

Stessi pezzi, più colonne. Il contenitore è quello della #261 (D22).

- **Barra laterale** della home, con **Analisi** attiva.
- **Intestazione**: il titolo, senza freccia indietro, e a destra «Report».
  Sotto, su una riga sola, il chip del conto e i quattro chip del periodo.
- Da 1280 due colonne: **a sinistra** il vetro e, sotto, entrate e uscite; **a
  destra**, larga 400, le spese per categoria e le uscite fisse.
- Il vetro ha la cifra con il suo confronto a sinistra e le tre parti a destra,
  come in home.
- Il grafico è **alto il 45% della finestra**, minimo 320, come approvato nella
  #261.
- Fra 1024 e 1279 una colonna, come sul telefono.

## 5. I dati del mockup

Gli stessi delle altre schede: novembre 2026, oggi è martedì 24, tutti i conti.

**Il mese**, come in home: flusso **+ € 1.343,68** = entrate 2.150,00 − spese
742,35 − abbonamenti 63,97. Dal 1° al 24 ottobre il flusso era € 1.010,00:
differenza **+ € 333,68**, cioè il 33%.

**Ultimi sei mesi** (entrate meno uscite fa le barre della home):

| | giu | lug | ago | set | ott | nov |
|---|---|---|---|---|---|---|
| entrate | 1.950 | 1.950 | 1.950 | 2.100 | 1.950 | 2.150,00 |
| uscite | 830 | 970 | 1.540 | 840 | 1.080 | 806,32 |
| flusso | 1.120 | 980 | 410 | 1.260 | 870 | 1.343,68 |

**Spese per categoria** (fanno € 742,35; Alimentari e Ristoranti sono le cifre
dei budget di Movimenti):

| categoria | importo | parte |
|---|---|---|
| Alimentari | € 265,40 | 36% |
| Ristoranti | € 131,50 | 18% |
| Trasporti | € 96,20 | 13% |
| Salute | € 84,00 | 11% |
| Abbigliamento | € 79,90 | 11% |
| Svago | € 52,35 | 7% |
| Regali | € 33,00 | 4% |

Nella B, Svago e Regali fanno «Altro»: € 85,35, 11%.

**La settimana** (dal 18 al 24 novembre): flusso **+ € 124,51** = entrate 200,00
− spese 63,50 − abbonamenti 11,99. I sette giorni prima: − € 141,60; differenza
**+ € 266,11**.

| | mer 18 | gio 19 | ven 20 | sab 21 | dom 22 | lun 23 | mar 24 |
|---|---|---|---|---|---|---|---|
| entrate | 200,00 | 0 | 0 | 0 | 0 | 0 | 0 |
| uscite | 0 | 0 | 0 | 0 | 11,99 | 2,20 | 61,30 |

Categorie della settimana: Alimentari € 42,80 (67%) · Ristoranti € 18,50 (29%) ·
Trasporti € 2,20 (3%).

**Uscite fisse di questo mese**: € 63,97.

## 6. Le tavole da consegnare

Dove una tavola non dice altro, si usa la **A** in tutte e tre le scelte.

| # | larghezza | tema | stato |
|---|---|---|---|
| 1 | telefono 414 | chiaro | Mese, **A** |
| 2 | telefono 414 | scuro (*sumi*, D2) | come la 1 |
| 3 | telefono 414 | chiaro | Mese, **B** in tutte e tre: percentuale, linee, ciambella |
| 4 | telefono 414 | chiaro | Settimana |
| 5 | telefono 414 | chiaro | Mese, toccato agosto nel grafico: la riga di lettura dice agosto, il resto della pagina non cambia |
| 6 | telefono 414 | chiaro | Tutto, con un anno solo: una coppia di colonne, «2026» |
| 7 | telefono 414 | chiaro | Mese, filtrato su Contanti: nessuna entrata, spese € 2,20 (Trasporti), abbonamenti zero, flusso − € 2,20 in aka, «Su tutti i conti» sotto le uscite fisse. A ottobre i Contanti non hanno movimenti: il confronto dice «− € 2,20», e nel grafico l'unica colonna è a novembre |
| 8 | telefono 414 | chiaro | Settimana senza movimenti |
| 9 | computer 1440 | chiaro | come la 1 |
| 10 | computer 1440 | scuro | come la 1, con tutte le categorie aperte |
| 11 | computer 1440 | chiaro | come la 3 |
| 12 | telefono 414 | chiaro | caricamento |

Per la tavola 6: entrate 2026 € 21.650,00, spese € 8.950,00, abbonamenti
€ 1.310,00, flusso + € 11.390,00. Le categorie sono quelle del mese, con cifre più
grandi a piacere purché facciano € 8.950,00.

### Da controllare guardandole

- La risposta a «meglio o peggio di prima?» si legge in un secondo, senza
  interpretare una percentuale.
- Il flusso di novembre è identico a quello della home: cifra, segno, colore,
  parti.
- Quanto valgono entrate e uscite di un mese si capisce **senza toccare** il
  grafico, almeno a grandi linee, dalla scala.
- Le colonne e le barre delle categorie non gridano: accenti solo lì, il resto
  neutro.
- Con «Settimana» il grafico non sembra rotto, anche se sei giorni su sette non
  hanno entrate.
- Una categoria si trova per nome, non confrontando sfumature.
- Sul computer la colonna di destra non resta molto più corta della sinistra.
- Nessun testo sotto i 12, nessun maiuscolo spaziato.

## 7. Cosa resta fuori

- **Il calendario delle spese e il confronto per categoria** (#168): hanno un mockup
  loro, «Seichi · Analisi, calendario delle spese (#168)». Le scelte stanno in
  `docs/storia/issue-168-calendario-spese.md` e nella D33 della v2.
- **Toccare una categoria** per aprirne i movimenti: Movimenti non ha un filtro per
  categoria nell'indirizzo.
- **Il report stampabile**. Usa gli stessi grafici: se qui cambiano forma, la
  pagina stampata va guardata di nuovo.
- **Periodi a scelta** (ottobre, il 2025).
- Le animazioni (Fase 29).
- Nel codice, non nel disegno:
  - le parti del flusso sono `entrate` e `uscite` di `getAnalyticsData()`, con le
    spese separate dagli abbonamenti, e il vetro è un pezzo solo fra home e
    Analisi;
  - i «7 giorni» di Movimenti partono da sette giorni fa, quindi sono otto giorni
    di calendario; la settimana di Analisi ne conta sette. Se le parti del flusso
    diventano porte, la lista aperta deve sommare il numero toccato: si allinea
    Movimenti;
  - il colore neutro della settimana cambia una regola di `numeri.md` («la
    settimana è già intera, e resta colorata»): si aggiorna lì;
  - con la A, «Entrate e uscite» a colonne cambia la v2 §9, che parla di
    «tratto sottile»;
  - i grafici restano di Recharts, con la riga di lettura annunciata agli screen
    reader.
