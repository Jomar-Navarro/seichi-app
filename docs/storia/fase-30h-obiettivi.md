# Fase 30h — Obiettivi sul modello approvato (#225)

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Cosa (2026-12-11)

L'ottava schermata della Fase 30 passata alla v2: `/risparmi`, la pagina di un
obiettivo, che non c'era, e il pannello che lo crea e lo modifica. Le fonti:
`docs/design/schede/obiettivi.md`, il canvas «Seichi · Obiettivi (Fase 30)» e
`docs/design/zen-glass-v2.md` (D23 e D24, scelte da Jomar sul mockup il
2026-12-10). Nessuna migration.

- **La lista**: una riga per obiettivo in un gruppo di pietra, con la barra e
  la didascalia (`ShareRow`, D23), la stessa riga di «Risparmi» in home. Prima
  erano card con un anello sul telefono e una barra sul computer. I raggiunti in
  una sezione loro, «Raggiunti». Nessun vetro: un totale in cima direbbe il
  falso, perché i versamenti si sommano e non calano mai.
- **[cambia cosa fa]: il tocco apre l'obiettivo** (D24), `/risparmi/[id]`, con
  quanto è stato messo via e tutti i suoi versamenti. Prima apriva la modifica,
  e i versamenti di un obiettivo non si vedevano da nessuna parte. «Modifica»
  sta nell'intestazione.
- **Il pannello** sul materiale della v2: `Field`, la data con la «×» che la
  toglie, la griglia delle icone, «Elimina obiettivo» come `CommandRow`.
- **Sul computer** l'elenco sta accanto alla pagina da 1280 (D21), come Conti.
  Finché non si apre un obiettivo, a destra ci sono i versamenti recenti
  (#261). Le misure stanno in `app/(main)/split-view.ts`, per tutte e due.

### Un numero, una funzione

- **`avanzamentoObiettivo()`** (`lib/totals.ts`): percentuale, quanto manca e
  «raggiunto». La percentuale si ferma a 99 finché il traguardo non c'è: un
  arrotondamento scriveva «100%» accanto a «manca € 4».
- **`progressoTraguardi()`**, per la home e per Obiettivi. ⚠️ Correggeva un
  difetto di prima: la home sommava tutti i versamenti e li divideva per tutti
  i traguardi, e un obiettivo superato copriva quello accanto ancora a zero.
  Con 2000 su 1000 e 0 su 1000 diceva 100%; ora ogni obiettivo conta al
  massimo il suo traguardo, e sono 50%.
- **Un obiettivo si cerca nella lista** (`loadGoals()`, `cache()` di
  `getGoals`), non con una lettura sua: il «Risparmiato» della pagina e quello
  della riga accanto sono lo stesso numero per costruzione.

### Decisioni prese scrivendo, non nella scheda

- **I versamenti filtrano per categoria E per tipo.** «Risparmiato» somma solo
  i `risparmio`, e una categoria che ha cambiato tipo porta con sé altri
  movimenti: senza il tipo, la lista non tornerebbe con la cifra sopra.
- **`useTransactionPages`**: la lista a pagine (richiesta superata scartata,
  «Carica altri», ricarica dopo un salvataggio) esce da `AccountDetailClient`
  e serve a tutti e due. Scritta due volte sarebbe divergita.
- **Lo scheletro in un `Suspense`, non in `loading.tsx`**, per la stessa
  ragione di Conti: varrebbe anche per `/risparmi/[id]`.
- **Senza obiettivi la lista accanto non si monta**: lo stato vuoto c'è una
  volta, nella pagina.
- **«l'8 novembre»**: l'articolo della data si accorda col numero, quindi
  «Raggiunto» ha due forme (`reachedOnLabel()`, `lib/goals.ts`).
- **Un obiettivo che non esiste più non è un errore di lettura**: «Obiettivo
  non trovato.», senza «Riprova».

### Scostamenti dal canvas, voluti

- **La conferma dell'eliminazione** prende il posto di «Salva modifiche», con
  la domanda, «Annulla» e il rosso pieno, come nei pannelli del movimento e del
  conto. Il canvas la mostrava come «Conferma eliminazione» nella riga stessa,
  sotto «Salva modifiche»: è la forma che Jomar aveva trovato ambigua nella 30e.
- **L'icona del calendario** resta nella casella della scadenza, come in ogni
  campo data dell'app.
- **«€ 3000» e non «€ 3.000»**: `Intl` in italiano non separa le migliaia sotto
  le cinque cifre. Vale per tutta l'app e da prima; i canvas mostrano il punto.

### Trovati nel collaudo

- **Il calendario di un campo si leggeva male sopra un pannello**: il fondo
  all'82% lasciava vedere il modulo fra i giorni, «Salva modifiche» compreso.
  Veniva dalla 30d, e c'era anche nel pannello del movimento. La sfocatura dei
  tre livelli non bastava: copriva l'anello, dipinto sotto, e il riquadro perdeva
  il bordo. Ora il fondo è pieno (`surface-float-solid`), e all'apertura il
  calendario si porta in vista: le ultime settimane finivano oltre il bordo.
- **Il titolo della pagina saltava di 5 pixel** all'arrivo dei dati: lo
  scheletro e lo stato vuoto non hanno il comando, alto 44. `PageHeader` è alto
  44 sempre.
- **Un nome oltre i 50 caratteri** della colonna dava la frase generica del
  server. Il campo si ferma lì, come quello del conto. Trovato perché il seme
  degli scatti ne scriveva uno di 51.

### Collaudo

Tutto sul Supabase locale (Docker), niente sulla produzione.

- `tests/e2e/obiettivi.spec.ts`, cinque scenari: la pagina con i soli suoi
  versamenti, e il vetro che cambia quando se ne elimina uno; la stessa parte in
  home e in Obiettivi; l'eliminazione, con «Annulla» e il ritorno alla lista;
  un obiettivo nuovo; il computer. Le controprove, provate insieme su una build
  rotta apposta, cadono tutte e cinque, ognuna sulla propria asserzione.
- Scatti a 414 e 1440, chiaro e scuro: lista, obiettivo in corso, raggiunto,
  senza traguardo, senza versamenti, non trovato, vuoto, pannello, calendario,
  conferma, home. Confrontati con le tavole del canvas.
- Lo scheletro e l'errore di lettura, che nella 30e non si erano potuti
  vedere: un lucchetto sulla tabella per il primo, il permesso di lettura tolto
  per il secondo, sul database locale.

Non visto: il telefono vero.
