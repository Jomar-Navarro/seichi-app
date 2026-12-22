# Viaggi, i contanti cambiati — #306

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva

Chi cambia 200 € in agenzia riceve meno di quanto dice il tasso ufficiale. Il cambio vero è
quanto si è dato diviso quanto si è ricevuto, e Jomar vuole che Seichi lo ricavi da lì.

Il giorno stesso in cui la #305 è arrivata in produzione ha chiesto come segnare i soldi già
convertiti. La risposta di allora (un conto contanti, un trasferimento e gli euro della prima
spesa scritti a mano) reggeva per un cambio solo.

### Come è fatto

- **Nessuna migration.** Lo schema della #305 comprendeva già la voce `cambio`: un
  trasferimento fra due conti miei, fuori dalle Spese e dalle posizioni. Dentro lo stesso
  conto (una carta che tiene due valute) non nasce nessun movimento.
- **I contanti rimasti sono una somma** (`cashLeft()`): i cambi arrivati in un conto meno le
  spese pagate da lì, in valuta e in euro. Non dipende dall'ordine, quindi un prelievo segnato
  in ritardo rimette a posto il resto. Non si salva niente.
- **Una spesa vale la sua parte degli euro rimasti.** Così le commissioni si dividono da sole
  e l'ultima spesa porta via il resto: spesi 32.000 yen, sono usciti proprio i 200 €.
- **Un cambio nuovo non tocca le spese scritte**: valgono gli euro salvati con ognuna.
- **Correggendo una spesa vale il suo cambio**, prima di quello dei contanti di oggi.
- **Più dei contanti segnati** si usa l'ultimo cambio, si avvisa e non si blocca: alla cassa
  non è il momento di cercare il prelievo che manca.

### Cosa è diverso dalle tavole

- C'è il campo della valuta ricevuta: la tavola la dava per scontata, e in uno scalo non lo è.
  La valuta dei contanti che si hanno entra anche fra quelle in cui scrivere una spesa.
- Un cambio è una riga fra le voci del viaggio («Soldi cambiati»): senza, non si poteva
  riaprire per correggerlo.
- «dall'ultimo cambio» accanto al tasso non c'è: con due cambi mescolati è una media.

### Il tocco doppio

Jomar, dal telefono: digitando in fretta, il tastierino degli importi scriveva la cifra due
volte. Era il difetto già trovato nel PIN (26a): un tocco solo che consegna due eventi. La
difesa stava solo lì, e il tastierino degli importi non l'aveva mai avuta. Ora è una funzione
sola (`isDuplicatePress()`), con l'ora dell'evento: lo stesso tasto entro 80 ms è un doppione.

⚠️ Su un computer il doppione non si riproduce: lo scenario lo simula con due click nello
stesso istante. Che basti si vede solo sul telefono: Jomar l'ha confermato il 2026-12-22.

### Trovato dalla revisione

Correggendo il conto di una spesa dalla carta ai contanti, restavano gli euro della carta: i
contanti finivano a zero yen e sotto zero euro. Ora prende il prezzo dei contanti, se
bastano. Verso un altro conto gli euro salvati restano: lì un prezzo certo non c'è.

### Resta fuori

- Riconvertire i contanti avanzati: si fa con un trasferimento fra i conti, e nel viaggio la
  valuta resta segnata come rimasta.
- **Una carta che tiene più valute**: le spese addebitate in euro prima di convertirci dei
  soldi contano come pagate con la valuta convertita. È il prezzo di una somma senza ordine,
  e si evita tenendo la valuta convertita in un conto a parte.
- Due conti di contanti nella stessa valuta, uno sotto zero: la riga ne mostra la somma.

### Collaudo

- `lib/trips.test.ts`: l'esempio del modello al centesimo, un cambio non tondo speso fino in
  fondo, due cambi mescolati, due valute nello stesso conto, più speso di quanto segnato.
- `supabase/tests/viaggi.test.sql`: il cambio fra due conti, nello stesso, corretto, eliminato.
- `tests/e2e/viaggi.spec.ts`: «i contanti cambiati», dove il saldo del conto dei contanti (il
  database) deve fare gli euro rimasti del viaggio (`cashLeft()`): due calcoli indipendenti.
