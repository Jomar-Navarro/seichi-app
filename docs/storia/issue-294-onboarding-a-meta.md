# #294 — l'onboarding lasciato a metà: una strada per tornare a finirlo

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

Notato da Jomar, scritto il 2026-12-21.

### Il difetto

A `/start` ci mandavano solo `login()` e `/callback`, cioè l'istante
dell'accesso. Chi ne usciva dopo (dall'indirizzo, o chiudendo e riaprendo la
PWA) restava nell'app, e niente gli indicava la porta. Due casi:

| dove si è fermato | che cosa ha | che cosa succedeva |
|---|---|---|
| **A**, prima di `/preference` | niente: né valuta, né conto, né categorie | girava per l'app con € al posto di una valuta mai scelta |
| **B**, fra `/preference` e `/category` | valuta e primo conto, zero categorie | l'app funziona, ma una spesa non si registra; nemmeno un nuovo login lo riportava indietro |

La porta non era chiusa (il layout di `(onboarding)` li lasciava entrare
entrambi): mancava l'indicazione.

### Caso A: un rimando nel proxy

Quando manca il cookie della valuta il proxy legge già `profiles.currency`
(#171). Se la lettura riesce e la valuta è NULL, ora manda a `/start`. Nessuna
richiesta in più.

- **Solo GET e HEAD.** Una server action è una POST all'indirizzo della pagina:
  un rimando la romperebbe.
- **Esenti** l'onboarding, `/api`, le pagine pubbliche con le uscite, e
  `/impostazioni/elimina`: chi si è registrato per sbaglio deve potersene
  andare senza configurare niente.
- **Una lettura fallita lascia passare.** «Non l'ho letto» non è «non ha
  finito»: rimandare chi ha finito è la strada della #116.
- Il redirect ricopia i cookie di sessione e le loro direttive di cache, come
  quello verso `/welcome`: ora li fa la stessa funzione, `redirectTo()`.

### Caso B: un invito, in due posti

Non un cancello: sapere «zero categorie» vorrebbe una lettura a ogni richiesta,
e chi le cancella tutte dalle impostazioni resterebbe chiuso nell'onboarding.
L'invito, deciso con Jomar, sta nella card dei primi passi e sotto il campo
Categoria del form del movimento, con le stesse parole.

- **Zero vuol dire di NESSUN tipo.** Con una sola categoria, di qualunque tipo,
  `/category` rimanda in home, e l'invito porterebbe in tondo. Perciò il form,
  che ha in mano solo le categorie del tipo a schermo, quando sono zero chiede
  se ne esiste almeno una. Chi ha categorie non paga quella lettura.
- **Nella card è la vista iniziale, non una quinta voce.** Le voci si contano
  («2 di 4») e lo stato di chiusura è legato a quelle quattro. Restano toccabili.
- **Costo**: un conteggio in più nella home, accanto a `first_steps()`, solo
  finché la card è aperta. Chi l'ha chiusa trova l'invito nel form.
- **Se la lettura fallisce l'invito non c'è** e il motivo si registra: dire
  «mancano le categorie» a chi le ha sarebbe falso.
- Il form chiude il pannello e aspetta `whenModalEntryGone()` prima di
  navigare, come la strada verso la regola ricorrente (#222).

### Una definizione, due domande

«Va fatto?» (login, `/callback`, proxy) e «si può ancora fare?» (il layout)
restano due domande diverse, ma i loro pezzi stanno in `lib/onboarding.ts`:
`needsOnboarding()`, `hasNoCategories()`, `gateAppliesTo()`.

### Che cosa resta scoperto

Chi è fermo su `/start` non vede un comando per uscire o per eliminare
l'account: `/impostazioni/elimina` è raggiungibile, ma solo dall'indirizzo.
Prima ci arrivava girando per l'app. Non era nella issue.

### Il collaudo

Tre scenari nuovi in `tests/e2e/onboarding.spec.ts`, e quello
dell'«abbandono dopo le preferenze» arriva a `/category` dall'invito, non più
dall'indirizzo. Sei controprove, ognuna caduta sulla frase dichiarata:

| difetto reintrodotto | rosso su |
|---|---|
| niente rimando nel proxy | «dalla home si torna a /start» |
| il metodo non si guarda | «una server action non si rimanda» |
| la lettura fallita vale come profilo vuoto | «una lettura fallita lascia passare» |
| la card non sa delle categorie | «l'invito in home» |
| niente invito nel form | «l'invito nel form» |
| il form guarda solo il tipo a schermo | «con una categoria di un altro tipo niente invito» |
