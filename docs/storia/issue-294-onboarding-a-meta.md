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
- **Da `/start` si esce.** Il rimando toglie il menu del profilo a chi non ha
  finito: senza «Esci» in fondo a quella pagina, chi è entrato con l'account
  sbagliato avrebbe dovuto configurarlo per lasciarlo. Nella PWA installata non
  c'è una barra degli indirizzi (trovato dalla revisione).
- **Chi si registra non eredita la valuta del dispositivo.** Il proxy legge il
  profilo solo se il cookie manca: con quello di chi c'era prima, uscito per
  sessione scaduta e non con «Esci», il rimando non sarebbe scattato mai.
  `signup()` e `/auth/confirm` ora lo tolgono (trovato dalla revisione).
- Il redirect ricopia i cookie di sessione e le loro direttive di cache, come
  quello verso `/welcome`: ora li fa la stessa funzione, `redirectTo()`.

### Caso B: un invito, in due posti

Non un cancello: sapere «zero categorie» vorrebbe una lettura a ogni richiesta,
e chi le cancella tutte dalle impostazioni resterebbe chiuso nell'onboarding.
L'invito, deciso con Jomar, sta nella card dei primi passi e sotto il campo
Categoria del form del movimento, con le stesse parole.

- **Zero vuol dire né di spesa né di entrata** (`ONBOARDING_CATEGORY_TYPES`), e
  la stessa lista decide se `/category` è aperta. Due definizioni scartate:
  - «nessuna del tipo a schermo»: chi ha solo entrate vedrebbe l'invito in una
    spesa, e `/category` lo rimanderebbe in home, in tondo;
  - «nessuna di nessun tipo», quella della issue: un obiettivo è una categoria, e
    crearlo, che è una delle quattro voci della card, spegneva l'invito e
    chiudeva `/category` a chi non aveva mai scelto niente (trovato dalla
    revisione).

  Il form, che ha in mano solo le categorie del tipo a schermo, chiede se ne
  esiste almeno una solo quando sono zero: chi ha categorie non paga quella
  lettura.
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

### Eliminare l'account da `/start` (#313)

Con la #294 si usciva da `/start`, ma per eliminare l'account bisognava conoscere
l'indirizzo: prima ci si arrivava girando per l'app. Deciso con Jomar: un link
accanto a «Esci», con le parole di Impostazioni, verso la pagina che c'è già, con
le stesse conferme. Non è in rosso: porta a una pagina, non elimina niente.
«Annulla» va a `/impostazioni`, e il rimando riporta a `/start`.

### Che cosa resta scoperto

- L'invito del form chiude il pannello, e ciò che c'era scritto si perde, come
  toccando la X.

### Il collaudo

Quattro scenari nuovi in `tests/e2e/onboarding.spec.ts`, e quello
dell'«abbandono dopo le preferenze» arriva a `/category` dall'invito, non più
dall'indirizzo. Nove controprove, ognuna caduta sulla frase dichiarata:

| difetto reintrodotto | rosso su |
|---|---|
| niente rimando nel proxy | «dalla home si torna a /start» |
| il metodo non si guarda | «una server action non si rimanda» |
| la lettura fallita vale come profilo vuoto | «una lettura fallita lascia passare» |
| la card non sa delle categorie | «l'invito in home» |
| niente invito nel form | «l'invito nel form» |
| il form guarda solo il tipo a schermo | «con una categoria di un altro tipo niente invito» |
| la registrazione lascia il cookie della valuta | «la valuta di un altro non fa saltare l'onboarding» |
| niente «Esci» su `/start` | il bottone non si trova |
| un obiettivo conta come categoria | «un obiettivo non è una categoria scelta» |

La suite intera ha trovato uno scenario che passava per il motivo sbagliato:
`limiti.spec.ts` usava un account senza valuta, il primo download seguiva il
rimando a `/start`, e il 200 atteso era quello di una pagina. Ora l'account è
configurato e lo scenario controlla che sia un CSV.
