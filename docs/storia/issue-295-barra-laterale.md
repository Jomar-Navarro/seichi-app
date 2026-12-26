# #295 — La barra laterale: tutto a vista, in vetro che galleggia

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva

La barra laterale era passata alla v2 con la 30b, ma il contenuto no. Tema ed «Esci» stavano dietro la card del
profilo, come sul telefono, dove però lo spazio manca. Le sette voci erano in fila, con Impostazioni in mezzo alle
pagine, e la card diceva «3 conti attivi», un numero che la home mostra già.

Lo stesso tema aveva due controlli: tre scelte in Impostazioni, e nel menu un interruttore che non sapeva dire
«Sistema» e, toccato, lo cancellava senza dirlo.

### Cosa è stato deciso, e perché

- **La variante C del canvas**, scelta da Jomar il 2026-12-15 (D31): il contenuto a vista, in una barra che galleggia.
  Scartate la stessa barra attaccata al bordo, e l'account in cima, in una card che senza il cambio di account (#292)
  non ha niente da fare.
- **Un controllo solo per il tema** (`ThemePicker`), a tre scelte: a parole in Impostazioni, a icone nella barra
  laterale e nel menu del profilo del telefono. L'interruttore è sparito ovunque: correggerne uno solo sarebbe stata
  la migrazione a campione.
- **Chi è entrato è un'informazione, non un comando**: avatar, nome ed email. Diventa un bottone con la #292, nello
  stesso posto e con la stessa misura.
- **L'email viene dalle claims**, senza una richiesta: serve solo a disegnare, e dopo un cambio può restare indietro
  di un'ora. Il conteggio dei conti, che costava una query a ogni render del layout, non c'è più.
- **La barra finisce a 256**, dove le pagine cominciavano già: staccata di 12 e larga 244. Per le pagine non cambia
  niente, e le misure dei vuoti della #261 restano.
- **Scorrono solo i due gruppi di pagine**: su una finestra bassa Impostazioni, tema ed «Esci» restano a vista.

### Trappole

- **La linea fra i due gruppi vale mezza voce esatta** (20, coi 4 di distacco): il ciottolo si misura in voci, e
  con un'altra altezza mancherebbe tutte quelle del secondo gruppo.
- **Il ciottolo che sfuma tornava a zero.** Passando a Impostazioni, che ha il suo, compariva un'ombra su Home: ora
  resta dov'era.
- **«Esci» è un modulo vero**, come su `/start` (#341): la barra sta nell'HTML del server, e prima dell'idratazione un
  `onClick` non farebbe niente.
- **Tema ed «Esci» non dipendono dal profilo**: stanno fuori dal `<Suspense>`, o con la lettura in corso, o fallita,
  sparirebbero.
- **40×44 e non 44×44 le icone del tema**: tre da 44 non stanno accanto a «Esci» nei 212 della barra. Dove «Sign out»
  non ci sta comunque, va a capo.

### Cosa resta fuori

- **Una barra stretta di sole icone fra 1024 e 1279**: non è stata disegnata.
- **Il cambio di account** nella riga del nome: è la #292.

### Collaudo

- `tests/e2e/barra-laterale.spec.ts`, con le controprove in testa al file: il tema scelto nella barra che vale in
  Impostazioni e viceversa, «Sistema» compreso; «Esci» con un tocco; il ciottolo nei due gruppi; il blocco in fondo che
  non salta all'arrivo del profilo.
- `tests/e2e/uscita.spec.ts`: l'uscita non riuscita dalla barra, e «Esci» prima che la pagina sia pronta.
