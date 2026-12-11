# Fase 30i — Investimenti sul modello approvato (#225)

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Cosa (2026-12-11)

La nona schermata della Fase 30 passata alla v2: `/investimenti`. Le fonti:
`docs/design/schede/investimenti.md`, il canvas «Seichi · Investimenti (Fase
30)» e `docs/design/zen-glass-v2.md` (D23 e D25). Nessuna migration.

- **Il capitale nel vetro**, neutro, con la spiegazione a un tocco (D5): «Gli
  acquisti meno le vendite: non il valore di mercato, che Seichi non conosce».
  Prima la spiegazione non c'era, e sul computer la card era blu.
- **Le posizioni**: una riga per posizione con la sua parte (`ShareRow`, D23),
  la stessa di Obiettivi e della home. Escono la ciambella con sei accenti a
  rotazione, dove una fetta verde e una rossa sembravano un guadagno e una
  perdita, e le card ripetute sotto.
- **Per tipologia** resta, se sono almeno due, tutta in ao e senza icona.
- **Lo scheletro**, che non c'era, in un `Suspense` chiavato sul conto.

Cambia cosa fa l'app, non solo come appare:

- **Esce la variazione** («↑ 12,3% rispetto al mese scorso»): confrontava i
  versamenti di due mesi, e stava sotto il capitale come se fosse cresciuto
  lui. Il confronto fra periodi è di Analisi (D25).
- **Entra «Acquisti di questo mese»**, il numero della riga «Investimenti» in
  home, che porta qui e qui non si ritrovava.
- **Entra «Acquisti e vendite»**, gli ultimi cinque: prima per controllarli si
  andava in Movimenti coi filtri. Il tocco apre il movimento.
- **La pagina vuota ha un comando**, e con un conto scelto parla di quel conto:
  «Nessun investimento ancora» era falso per chi ne aveva su un altro.
- **La tipologia ignota non si scrive**: il cartellino «Altro» compariva su ogni
  posizione registrata a mano.

### Un numero, una funzione

- **`riepilogoInvestimenti()`** (`lib/investments.ts`): le somme, le due
  divisioni e gli acquisti del mese, una funzione pura con i suoi test. Prima
  stavano dentro la server action, senza prove.
- **«Acquisti di questo mese» usa le regole della home, orologio compreso.**
  `getDashboardTotals()` prende il mese dal server, e così fa questa. Il mese del
  client sarebbe più giusto, ma solo qui: nelle prime ore del primo del mese la
  riga della home direbbe un numero e la pagina che apre un altro.
- **L'elenco guarda la sola origine** (`soloOrigine` in `getTransactions()`).
  Il capitale filtra su `account_id`; la lista di Movimenti anche su
  `to_account_id`, perché lì è un estratto conto. Un acquisto arrivato sul conto
  titoli sarebbe stato nell'elenco e non nella cifra sopra.
- **La percentuale sta fra 1 e 99** quando le parti sono almeno due: «0%» accanto
  a un capitale e «100%» accanto a un altro sono entrambe false. Come quella degli
  obiettivi (30h).

### Pezzi in comune

- **`RecentMovements`** era `RecentDeposits`: «Versamenti recenti» e «Acquisti e
  vendite» sono la stessa lista con altre parole.
- **`CategoryIcon`**: la ricerca dell'icona era scritta in tre posti.
- **`movementDetail()`**, il sottotitolo di una riga, esce da `TransactionSheet`.
- **`StoneGroup divider="text"`**: senza icona la linea parte dal margine.
- **Il selettore del conto si apre sempre da sinistra**: l'allineamento a destra
  serviva alla sola pagina Investimenti di prima, dove stava in fondo alla riga.

### Trovati scrivendo

- **`altro` scritto dall'import è «non si sa»**, come NULL. L'import lo scrive
  quando non riconosce il titolo, e contava come una tipologia vera: una posizione
  metà ETF e metà non riconosciuta risultava mista, e perdeva la sua etichetta.
- **Con una posizione sola la riga non ha didascalia** (tavola 3). La prima
  stesura metteva la tipologia al posto della percentuale: «ETF» sotto «ETF».

### Trovati nella review

Tre revisori che non avevano scritto il codice: i numeri e le letture,
l'interfaccia, i residui e i test. Nessun difetto grave. Corretti:

- **Una tipologia fuori elenco si mostrava col testo del database.** La colonna è
  un `varchar` senza vincolo, e la pagina di prima ripiegava su «Altro». Ora la
  tipologia è un tipo, il ripiego sta nel calcolo, e un nome mancante nei
  dizionari non compila. Oggi nessuna riga vera ci arriva: l'import scrive solo
  valori noti.
- **`getTransactions()` rispondeva 500** a un `tipo` che non è né un testo né una
  lista: `in()` lanciava.
- **Uno scenario cercava «70» nel capitale**, e «70» sta anche in «570», il numero
  che si legge quando il filtro sul conto salta.

Cambia un testo anche in Obiettivi: un versamento senza categoria dice «Senza
categoria», come in Movimenti, e non «—».

Visto e lasciato: in home, fra 1024 e 1300 circa, con un nome oltre i 30 caratteri
la tendina dei conti esce a destra dello schermo. C'era già, e con i nomi comuni
non succede.

### Collaudo

Tutto sul Supabase locale (Docker), niente sulla produzione.

- `lib/investments.test.ts`, dodici prove sulla funzione pura, provate rompendo
  il calcolo in tredici punti.
- `tests/e2e/investimenti.spec.ts`, sei scenari: le parti con una posizione
  negativa, gli acquisti del mese uguali alla home anche in un mese con una
  vendita, il filtro sul conto, il vuoto di un conto, una posizione sola con un
  acquisto eliminato, il computer. Le controprove su una build rotta apposta
  cadono tutte, ognuna sulla propria asserzione. `movimento.spec.ts` (il + durante
  lo scheletro) copre anche lo scheletro nuovo.
- Scatti a 360, 414, 768, 1024, 1280 e 1440, chiaro e scuro, e in inglese: quattro
  posizioni, una, una negativa, la spiegazione aperta, la tendina dei conti, i due
  vuoti, lo scheletro, l'errore della pagina e quello dei soli acquisti (il permesso
  di lettura tolto sul database locale).

Due rossi che non dicevano niente sul codice, per chi rifà il giro:

- **Lo scheletro a 1440 mancava** quando la stessa sessione passava da 414 a 1440:
  la barra laterale che si accende chiede un `router.refresh()` (`Sidebar.tsx`), e
  il contenuto arriva da lì. Non è un difetto: basta aprire prima una pagina a
  quella larghezza.
- **«JWT issued at future»** subito dopo una build: gli orologi dei container erano
  indietro di un istante. Lo scenario cade prima di cominciare, quindi una
  controprova caduta così va rifatta.

Non visto: il telefono vero.
