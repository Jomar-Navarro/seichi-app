# #164 — «Annulla» al posto della conferma

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Cosa (2027-01-01)

Eliminare un movimento, una regola ricorrente, una categoria o una ricevuta non chiede più
conferma: la riga sparisce e per cinque secondi una barra dice «Movimento eliminato ·
Annulla». L'eliminazione vera parte allo scadere. Deciso con Jomar: la barra **sostituisce** la
conferma per le cose piccole. Obiettivi, conti, viaggi, import e account la tengono. Nessuna
migration.

### Com'è fatto

- **`lib/pending-deletion.ts`**: una sola eliminazione in sospeso per tutta l'app, e gli id
  nascosti. La seconda conferma la prima.
- **`UndoBar`**, montata dal layout, sopra la barra di navigazione e sopra i pannelli, sotto
  il velo del PIN. In un pannello aperto sta sopra il suo fondo: «Salva» resta libero.
- **`useDeleteWithUndo()`** la avvia, **`useVisibleRows()`** toglie la riga dalle liste.

### Le scelte

- **Niente è eliminato finché la barra c'è**, nemmeno sul server: annullare non deve
  ricostruire niente, e la ricevuta col suo file non è mai stata toccata. L'alternativa, una
  colonna `deleted_at`, avrebbe chiesto a ogni lettura e a ogni totale di ricordarsene.
- **I totali cambiano all'eliminazione vera**: per cinque secondi la riga non c'è e il saldo la
  conta ancora. Correggerli nel browser vorrebbe una seconda formula per ogni numero.
- **Chiudere la scheda conferma.** La richiesta di una Server Action muore con la pagina, e la
  riga sarebbe tornata alla riapertura: lì parte una `fetch` con `keepalive` verso
  `/api/elimina`, che chiama la stessa action. Vale anche andando in secondo piano: su un
  telefono può essere l'ultimo istante in cui l'app gira. Il prezzo è che tornando dopo un
  attimo su un'altra app non si può più annullare.
- **Una categoria in uso si controlla prima.** Il rifiuto esisteva già, dentro la conferma;
  senza, si sarebbe letto «Categoria eliminata» e poi il contrario.
- **Lo scudo del doppio tocco.** Tolta la conferma, il secondo tocco cadeva sulla riga salita
  al posto della prima, o sulla barra di navigazione dietro il pannello chiuso, che conferma.
- **Il tempo si ferma** col mouse sulla barra o col fuoco da tastiera. Con la tastiera il
  fuoco passa ad «Annulla», perché la riga che l'aveva non c'è più.
- **Un'annotazione presa senza rete tiene la conferma**: sta solo sul dispositivo.

### Collaudo

- Nove prove unitarie sul registro; undici scenari in `annulla.spec.ts`.
- Otto controprove su build rotte apposta. Alla prima build c2 e c6 non hanno provato niente:
  la barra spostata in basso da c8 copriva i comandi da toccare. Ripetuta, c2 era verde perché
  lo scenario aspettava più dei cinque secondi: lo scenario era sbagliato, ora aspetta meno.

Non visto: il telefono vero, e VoiceOver. Lo scenario controlla che la frase arrivi alla
regione degli annunci, non che venga letta. Dentro un pannello modale VoiceOver potrebbe non
raggiungere la barra, che sta fuori dal `dialog`.
