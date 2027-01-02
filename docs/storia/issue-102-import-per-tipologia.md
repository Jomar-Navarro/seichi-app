# #102 — Import: gli acquisti per tipologia, e il conteggio che porta alla card

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Cosa (2027-01-02)

Due rifiniture del passo «gruppi» di `/impostazioni/importa`. Nessuna migration.

1. Gli acquisti e le vendite di un estratto Trade Republic fanno un gruppo per tipologia (ETF,
   Azioni, Crypto, Altro), ognuno con la sua categoria. Prima tutti i `BUY` del file stavano in
   una card sola: 110 righe con una tendina per Bitcoin, Disney e un ETF mondiale.
2. «{n} gruppi da decidere», in fondo alla lista, è un comando: porta al primo che manca, e i
   tocchi dopo ai successivi, a giro.

### Le scelte

- **La tipologia entra nell'identità del gruppo**, e la riga resta l'unica fonte di ciò che si
  scrive. È il verso opposto di ciò che `ParsedGroup` vietava (un valore di gruppo che scavalca
  quello di riga): il gruppo si stringe finché le sue righe sono uguali.
- **La tipologia mappata, non `asset_class`**: due classi sconosciute si scrivono tutt'e due
  `altro`, e sarebbero due card uguali.
- **Un campo suo, `assetKey`**, non `detail`: quello viene dal file e non si traduce, e si
  sarebbe letto «etf» minuscolo.
- **Anche le vendite**, o non compenserebbero la stessa posizione (#52).
- **Una riga senza `asset_class`** sta in un gruppo senza nome: nel database va NULL, non `altro`.
- **Il giro riparte dall'ultima card mostrata**, non dal primo gruppo rimasto: chi ne salta uno
  non ci viene riportato a ogni tocco (`nextUndecided()`).
- **Il fuoco segue lo scorrimento, con l'anello anche dopo un tocco** (`focusVisible`): in una
  lista che sta tutta a schermo non scorre niente, e il comando sarebbe sembrato rotto. Un browser
  che non conosce l'opzione porta il fuoco senza disegnare l'anello: misurato in Chromium e
  Firefox, non in Safari.
- **Si centra l'intestazione con le scelte, non la card**: con quaranta righe aperte il centro
  della card sono le righe.

### Cosa resta com'è

- **Gli import già fatti**: chi vuole dividerli annulla il lotto e reimporta.
- **Il profilo generico**: non ha una colonna della tipologia.
- **Due tipologie nella stessa categoria** si possono ancora scegliere: per questo
  `/investimenti` tiene le due divisioni, per posizione e per tipologia (#61).

### Collaudo

- Unitarie sul parser e sul giro; sul parser di prima ne cadono sei.
- Due scenari nuovi in `import.spec.ts`, e tre controprove su build rotte apposta: la tipologia
  fuori dal gruppo, `block: "end"` (la card finiva 18 px sotto il bordo della barra), il giro
  senza memoria. Ognuna cade dove previsto.
- L'estratto è sintetico: il file vero di Jomar, 110 acquisti per € 3.578,50, non è stato provato.
