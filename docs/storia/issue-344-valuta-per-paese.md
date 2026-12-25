# #344 — la valuta si trova dal paese

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva (2026-12-24)

Le valute del viaggio stavano in una tendina alfabetica di 82 voci. Chi arriva in un paese sa come
si chiama il paese, non sempre come si chiama la sua moneta, e non gli restava che scorrere.

### Come è fatto

- **`lib/currency-countries.ts`**: ogni valuta coi paesi dove si usa, dai dati CLDR 49. Prima
  della barra quelli di cui è la moneta, dopo quelli che usano la moneta di un altro. Le valute
  sono diventate 147: tutte quelle in corso con zero o due decimali.
- **`lib/currency-search.ts`**: nomi e paesi li dice `Intl`, le poche parole in più
  (`currency-words.ts`) sono quelle che la gente usa: «Dubai», «yen», «sterlina inglese».
  Prima chi ha la parola intera («Niger» prima di «Nigeria»), poi chi comincia così.
- **`TripCurrencyPicker`**: il pannello, dallo stesso disegno della libreria delle icone. Lo aprono
  il modulo del viaggio, «Altra valuta» nella spesa e il cambio di contanti.
- **`lib/word-search.ts`**: la ricerca a parole delle icone (#147), ora di tutte e due.

### Cosa è stato deciso, e perché

- **Un pannello e non un campo dentro la tendina**, che si aprirebbe nel poco posto lasciato
  dalla tastiera, e si chiude appena il suo comando si sposta.
- **La riga dice i paesi, non solo il nome**: è la conferma che la valuta trovata è quella giusta.
- **Le valute con tre decimali restano fuori** (gli importi sono `numeric(10,2)`), ma si trovano:
  chi cerca «Tunisia» legge quale moneta è e in quale segnare la spesa. «Nessun risultato» lo
  avrebbe mandato a controllare come aveva scritto.
- **Nel cambio di contanti la propria valuta non si sceglie, e lo si dice**: per lo stesso motivo.
- **Dall'elenco non si toglie niente**: `isTripCurrency()` sta anche nelle action, e una spesa in una
  valuta uscita dall'elenco non si potrebbe più correggere.

### Trovato lavorandoci

- Il tastierino dell'importo ascolta la tastiera fisica su `window`, e con un pannello aperto sopra
  si prendeva le cifre e Backspace del campo di ricerca. Ora da inerte non ascolta, e la difesa che
  stava in `TripExpenseSheet` non serve più.
- La revisione ha trovato che ritoccare la valuta già scelta, il gesto di chi esce senza cambiare,
  cancellava l'importo in euro scritto a mano: la tendina di prima non richiamava `onSelect`.
- E che i nomi di `Intl` non sono quelli che si scrivono: «Bosnia & Herzegovina» con «and», «Malaysia»
  per «Malesia». Trecento nomi comuni provati nelle due lingue; le parole mancanti sono nel dizionario.

### Collaudo

- `lib/currency-search.test.ts`: 20 mutazioni, cadono tutte. La
  tabella è stata confrontata coi dati CLDR 49, e il servizio dei cambi (#308) conosce tutte e 147
  le valute.
- `viaggi.spec.ts`: «la valuta si trova dal paese», «uno scalo», «i contanti di due valute»; «su un
  telefono basso» prova la tendina lunga sulle categorie, che ora è l'unica (s19).
