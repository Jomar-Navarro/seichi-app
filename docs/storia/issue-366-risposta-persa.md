# #366 — la risposta si perde, la riga resta una

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva

Trovato lavorando alla #341. Si tocca «Salva», il server scrive, e la rete cade prima della risposta: per Next la
richiesta non è mai arrivata, e al ritorno della rete la ripete da sé (`experimental.useOffline`). Il movimento
diventava due con un tocco solo. Lo stesso per chi riprovava dopo un errore del servizio.

Gli scenari, scritti prima della correzione, l'hanno trovato anche dove la issue chiedeva solo di guardare:
ricorrenti, conti, categorie, obiettivi. E nelle ricevute, che la issue non nominava ma che partono con lo
stesso «Salva».

### Cosa è stato deciso, e perché

- **L'id lo sceglie il pannello, uno per apertura** (`newUuid()`), come nei viaggi e in Pianifica. Per una ricevuta
  uno per foto, per il conto creato durante un import uno per conto.
- **La seconda volta non si tratta ovunque allo stesso modo**:
  - il movimento si riscrive (`upsert`), come faceva già quello nato da un'annotazione (#351);
  - conto, categoria e obiettivo passano alla loro action di modifica. Un `upsert` avrebbe saltato i suoi
    controlli: il tipo di una categoria già usata, il conto di un viaggio;
  - la ricevuta restituisce quella di allora, e toglie il file caricato due volte;
  - la ricorrenza si riconosce e basta: vedi la prima trappola.
- **Una ricorrenza cambiata dopo l'errore non si corregge da lì: lo si dice.** Il suo movimento può essere già nato
  coi dati di prima, e «salvata» sarebbe falso per metà.
- **`saveTransaction()` sa se l'id è di un'annotazione** (`noted`), invece di dedurlo dal fatto che c'è: ora c'è
  sempre, e ogni salvataggio avrebbe pagato la lettura di `trip_expenses`.
- **`CategorySheet` non ricorda più la categoria appena creata**: l'id è lo stesso dall'inizio, e riprovare ricade
  sulla stessa riga.

### Trappole

- ⚠️ **Un `upsert` su una ricorrenza raddoppia il movimento.** La prima richiesta ha già generato quello dovuto e
  spostato avanti `next_run`; riscriverla lo riporta indietro, e la generazione che segue lo scrive di nuovo.
- **Creare un conto durante l'import non aveva `catch`**: un'action che sollevava lasciava «Crea» spento, senza
  una parola.

### Guardati, e già a posto

Viaggi (id del client ovunque; `save_trip()` toglie le persone che non riceve più), Pianifica, budget
(`set_budget()` riscrive lo stesso periodo), onboarding (legge prima di scrivere), import (`import_key`; la seconda
volta dice che i movimenti c'erano già).

### Cosa resta fuori

- **Chi dopo un errore accende o spegne «Ripeti»** passa da un movimento a una ricorrenza: sono due tabelle, e se il
  primo tentativo era arrivato restano tutti e due.
- **Chi chiude il pannello dopo un errore e ricomincia da capo** apre un pannello nuovo, con un id nuovo.
- **Una foto aggiunta a un movimento che esiste già e scelta di nuovo dopo un errore** è una foto nuova: lo stesso id
  butterebbe la seconda, che può essere un'altra.

### Collaudo

- `tests/e2e/risposta-persa.spec.ts`, con le controprove in testa. Tutti gli scenari sono stati visti rossi, con due
  righe, sul codice di prima.
- Appena acceso Docker, un account di prova può cadere su «JWT issued at future»: è l'orologio del contenitore.
