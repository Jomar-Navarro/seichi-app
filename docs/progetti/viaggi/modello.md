# Viaggi — i soldi, lo schema, il codice da toccare

> Il contratto del nucleo. Lo leggono la migration, `lib/trips.ts`, le action e
> le prove. Le schermate stanno in `docs/design/schede/viaggi.md`.
> I riferimenti al codice sono del 2026-12-21: verificali prima di usarli.

## 1. L'idea

Ogni viaggio ha un **conto collegato**, creato e gestito da Seichi. Il suo saldo
è la **mia posizione** verso il gruppo: sopra zero mi devono, sotto zero devo io.

Così bastano due tipi di movimento che esistono già: la mia parte è una `spesa`,
e tutto il resto è un `trasferimento`, che non entra in Spese, Entrate, Flusso,
budget e Disponibile. Segnare 60 € di spesa e poi 40 € di entrata darebbe lo
stesso saldo, ma ognuno di quei numeri sarebbe falso.

## 2. Che movimenti nascono

`T` è l'importo della spesa, `s` la mia parte, entrambi nella valuta del profilo.

| caso | movimenti | conto pagante | Spese | conto del viaggio |
|---|---|---|---|---|
| pago io, partecipo con altri | `trasferimento` T pagante → viaggio, `spesa` s dal viaggio | −T | +s | T − s |
| pago io, solo per me (s = T) | `spesa` T dal conto pagante | −T | +T | 0 |
| pago io, non partecipo (s = 0) | `trasferimento` T pagante → viaggio | −T | 0 | +T |
| paga un altro, partecipo | `spesa` s dal viaggio | 0 | +s | −s |
| paga un altro, non partecipo | nessuno | 0 | 0 | 0 |
| rimborso verso di me | `trasferimento` viaggio → conto che riceve | +T | 0 | −T |
| rimborso da me | `trasferimento` conto pagante → viaggio | −T | 0 | +T |
| rimborso fra altri due | nessuno | 0 | 0 | 0 |
| cambio di contanti | `trasferimento` T conto d'origine → conto dei contanti; nessuno se sono lo stesso | −T | 0 | 0 |

Una spesa produce al massimo un `trasferimento` e una `spesa`: un vincolo unico
su `(trip_expense_id, type)` lo impone.

### Il caso di prova

Tutto pagato con la carta, a 1 € = 170 ¥. Le stesse cifre stanno nella scheda, e vanno usate nei test:
sono già verificate a mano.

| giorno | spesa | paga | per chi | yen | euro | mia parte |
|---|---|---|---|---|---|---|
| 14 ottobre | Alloggio | Anna | tutti | — | 540,00 | 180,00 |
| 3 novembre | Cena | io | tutti | 10.200 | 60,00 | 20,00 |
| 4 novembre | Treno | Marco | tutti | 15.300 | 90,00 | 30,00 |
| 4 novembre | Museo | io | io e Anna | 6.800 | 40,00 | 20,00 |
| 5 novembre | Pranzo | io | io | 1.700 | 10,00 | 10,00 |

- Totale del gruppo 740,00. Parti: io 260,00, Anna 250,00, Marco 230,00.
- Pagato: io 110,00, Anna 540,00, Marco 90,00.
- Posizioni: io **−150,00**, Anna +290,00, Marco −140,00. La somma è zero.
- Per pareggiare: io 150,00 ad Anna, Marco 140,00 ad Anna.
- Il mio conto pagante scende di 110,00, le Spese salgono di 260,00, il conto del
  viaggio vale −150,00, e il Saldo complessivo scende di 260,00.

## 3. Quanto vale una spesa in euro

Non esiste «il cambio del viaggio». Chi cambia 200 € in un'agenzia riceve meno di
quanto dice il tasso ufficiale, perché dentro ci sono margine e commissioni; allo
sportello e con la carta il costo è un altro ancora. **Il cambio vero è quanto è
uscito diviso quanto è arrivato**, e Seichi lo ricava da lì invece di chiederlo.

**I contanti cambiati.** Un `cambio` registra due importi: quanto è costato in
tutto, commissioni comprese, e quanto si è ricevuto. Vale per l'agenzia e per il
prelievo. Da quel momento una spesa in quella valuta pagata da quel conto costa la
sua parte di ciò che resta:

`euro della spesa = euro rimasti × importo ÷ valuta rimasta`

| cosa succede | restano | la spesa vale |
|---|---|---|
| cambio 200,00 € → 32.000 ¥ | 32.000 ¥, 200,00 € | |
| spendo 8.000 ¥ | 24.000 ¥, 150,00 € | 50,00 € |
| cambio 100,00 € → 17.000 ¥ | 41.000 ¥, 250,00 € | |
| spendo 4.100 ¥ | 36.900 ¥, 225,00 € | 25,00 € |
| spendo gli ultimi 36.900 ¥ | 0 ¥, 0,00 € | 225,00 € |

Le tre spese sommano ai 300 € cambiati: le commissioni si dividono da sole fra chi
partecipa, e non serve una spesa a parte. Il resto si calcola dalle voci del
viaggio, per conto e valuta, e non si memorizza.

**Il cambio proposto**, nell'ordine, al primo che c'è:

1. i contanti rimasti, se si paga da un conto che ne ha in quella valuta;
2. il cambio dell'ultima spesa nella stessa valuta, dallo stesso conto;
3. il cambio di riferimento di oggi, chiesto a un servizio solo se mancano i primi due (#308);
4. niente: si chiede, e si può rispondere col cambio o con gli euro.

È sempre una proposta: gli euro si correggono a mano, per esempio con l'addebito
della carta. Se la spesa supera i contanti rimasti si usa l'ultimo cambio e lo si
dice, senza bloccare: di solito manca un prelievo da registrare, e alla cassa non è
il momento.

**Più valute.** Uno scalo o un secondo paese portano un'altra valuta nello stesso
viaggio, quindi la valuta sta sulla singola voce; quella di `trips` è solo la prima
proposta. ⚠️ Yen e renminbi hanno lo stesso simbolo stretto, «¥», e decimali
diversi (0 e 2, provato con `Intl`): nel viaggio una valuta estera si scrive col
codice, «CNY 120,00», mai col solo simbolo.

## 4. Le invarianti

Ognuna ha una prova che cade se la togli.

1. **Saldo del conto del viaggio = pagato da me − mie parti − rimborsi ricevuti +
   rimborsi fatti**, dopo ogni inserimento, modifica ed eliminazione. È la prova
   più importante: confronta due calcoli indipendenti (`account_balances` e le
   quote).
2. **Le quote sommano all'importo, al centesimo.** Si divide in centesimi interi;
   il resto, un centesimo a testa, parte da chi ha pagato se partecipa, poi segue
   l'ordine dei partecipanti. 10,00 in tre fa 3,34 + 3,33 + 3,33. In una valuta
   senza decimali l'unità è l'intero (`currencyDecimals()`).
   Con gli **importi diversi** la somma deve fare l'importo nella valuta d'origine,
   o non si salva; gli euro di ognuno sono in proporzione, troncati al centesimo,
   e il resto si dà con lo stesso ordine.
3. **Le posizioni di tutti sommano a zero.**
4. **Un rimborso non cambia Entrate, Spese né Flusso.**
5. **Un movimento di viaggio cambia solo insieme alla sua spesa.**
6. **Un cambio nuovo o corretto non tocca le spese già registrate**: valgono gli
   euro scritti allora.
7. **Spesi tutti i contanti, gli euro delle spese sommano a quelli cambiati**, se
   nessuno li ha corretti a mano.
8. **Un viaggio si chiude solo con tutte le posizioni a zero**, anche quelle fra
   gli altri.

## 5. Lo schema

È nella migration `20261125_trips.sql`, che ha la precedenza su questo riassunto.

```sql
trips          id, user_id, name varchar(50), start_date date, end_date date null,
               currency varchar(3),          -- la prima proposta per una spesa
               pay_account_id null,          -- il conto scelto creandolo, per la prima spesa
               home_currency varchar(3),     -- la valuta del profilo quando è nato
               created_at;  unique (id, user_id)

accounts       + trip_id uuid null, unique, (trip_id, user_id) → trips

trip_people    id, user_id, trip_id, name varchar(50) null, is_me boolean, position int
               -- il nome manca solo sulla riga is_me: «Tu» lo scrive l'app
               -- una sola riga is_me per viaggio (indice unico parziale)

trip_expenses  id, user_id, trip_id, kind varchar(10),   -- spesa | rimborso | cambio
               date, notes varchar(255), category_id null,
               payer_id → trip_people, payee_id null → trip_people,  -- payee solo sul rimborso
               account_id null,              -- da dove escono i soldi, se pago io
               to_account_id null,           -- dove arrivano: rimborso verso di me, cambio
               split varchar(10),            -- uguali | diverse; null su rimborso e cambio
               original_amount numeric(14,2) > 0, currency varchar(3),
               amount numeric(10,2) > 0,     -- nella valuta del profilo: è quello che conta.
                                             -- in un cambio, tutto ciò che è uscito
               created_at

trip_shares    expense_id, person_id, trip_id, user_id,
               amount numeric(10,2) >= 0,           -- un centesimo in tre lascia due zeri
               original_amount numeric(14,2) null,  -- solo con split = diverse
               primary key (expense_id, person_id)

transactions   + trip_expense_id uuid null, (trip_expense_id, user_id) → trip_expenses
                 on delete cascade, unique (trip_expense_id, type)
```

Le scelte che non si leggono dalle colonne:

- **Il legame sta su `accounts.trip_id`**, non su `trips`. Ogni lettore di conti
  ha già la riga davanti e distingue un conto di viaggio senza join. Non si usa
  `accounts.type`, che decide solo icona ed etichetta (`lib/accounts.ts`).
  `account_balances` espone la colonna in coda.
- **Nessun cambio si salva**: è sempre `original_amount / amount` di una voce.
  Una copia divergerebbe appena si correggono gli euro con l'addebito vero.
- **Il cambio di contanti è una voce del viaggio**, non una tabella sua: ha gli
  stessi due importi e passa dalla stessa porta. Non ha quote e non entra nelle
  posizioni.
- **`trip_shares` non è un totale memorizzato**: è un fatto («chi ha partecipato
  e per quanto»). Con gli importi diversi tiene anche ciò che si è scritto, nella
  valuta d'origine: correggendo gli euro con l'addebito vero, le parti si
  ricalcolano da lì e non da cifre già arrotondate.
- **`original_amount` è più largo**: in rupie o dong un volo supera i milioni.
- **`CURRENCIES` resta l'elenco del profilo** (cinque). I viaggi ne hanno uno loro,
  più lungo (renminbi compreso), con un tipo suo: unirli offrirebbe nel profilo
  valute che l'app non ha provato.
- **«Seichi non converte» (#171) resta vero ovunque tranne qui.** Il viaggio
  converte una volta sola, alla scrittura, e tiene l'importo d'origine. La regola
  in `CLAUDE.md` va aggiornata con questa eccezione.

### Il budget (#312)

`20261126_budget_plans.sql`. Un piano è di un viaggio oppure di un mese (Pianifica, #146).

```sql
budget_plans      id, user_id, month date null, trip_id null    -- uno solo dei due
budget_plan_rows  id, plan_id, trip_id, user_id, side varchar(10),   -- soldi | voci
                  type null, category_id null, label varchar(50),
                  amount numeric(10,2) >= 0, per_day boolean, position
```

Nel viaggio il budget è l'unica riga `soldi`, un limite è una riga `voci` con la sua
categoria. Lo speso non si salva: è la mia parte delle spese.

- `restano = budget − mia parte`, anche delle spese pagate da altri o prima di partire.
- `al giorno = restano ÷ giorni che mancano`, oggi compreso, per difetto. Prima di partire i
  giorni sono tutti; senza una data di ritorno non si calcola.
- Nel caso di prova, con 900,00 di budget: ne restano 640,00, e il 5 novembre sono 53,33 al
  giorno per 12 giorni.
- Nella valuta del posto (#374) si riparte da ciò che resta, non dai 53,33 già arrotondati, col
  cambio dell'ultima voce in quella valuta o quello di oggi, e di nuovo per difetto: a 160 yen per
  euro sono 8.533. Si calcola a schermo e non si salva.

### Una sola porta per scrivere

`save_trip_expense()` (`security invoker`, `search_path = ''`) scrive in una
transazione la spesa, le quote e i movimenti. Fa anche la modifica: ricalcola e
sostituisce i movimenti. `delete_trip_expense()` elimina, e la cascata su
`trip_expense_id` porta via i movimenti. Perché: tre scritture separate dal client lasciano, al primo
errore di rete, un conto che non torna, e in viaggio la rete cade.

La divisione serve anche a schermo, mentre si scrive. La fonte è la funzione SQL;
`lib/trips.ts` ne ha la copia per l'anteprima, e un caso di prova comune tiene
insieme le due.

**Le tabelle non si scrivono dirette.** Le funzioni accendono `seichi.trip_write` per la
loro transazione; senza, un trigger rifiuta con `SR412` ogni scrittura dell'utente su
viaggi, persone, voci, quote, sui movimenti con `trip_expense_id` e sul conto collegato.
La RLS da sola lasciava scrivere una spesa senza i suoi movimenti.

**Eliminare un viaggio** passa da `delete_trip()`, che toglie prima le spese. Affidato
alle sole cascate falliva: persone, conto e spese si tengono a vicenda, e l'esito
dipende da quale trigger scatta prima.

**Chiuso** non è una colonna: è il conto collegato archiviato, e lo cambia solo
`close_trip()`, che controlla le posizioni. Riaprire si rifiuta (`SR413`) se nel frattempo
la valuta del profilo non è più `home_currency`: gli importi sono in quella.

**Gli id li manda il client**: un salvataggio ripetuto riscrive la stessa riga. È la
difesa dal doppio tocco e dalla rete che cade dopo aver salvato.

## 6. Il codice di oggi che va toccato

| dove | cosa succede senza intervento |
|---|---|
| `updateTransaction()`, `deleteTransaction()` in `app/(main)/action.ts` | si modifica metà di una spesa e la posizione non torna. Rifiutano se `trip_expense_id` c'è; nelle liste il tocco apre la spesa del viaggio |
| `saveTransaction()`, `createRecurringRule()`, `updateRecurringRule()` | una POST diretta scrive sul conto del viaggio. Il rifiuto sta nelle action, non solo nel form |
| `TransactionForm`, `RecurringSheet` (`useAccountRows`), `ImportFlow`, `importa/actions.ts` | il conto del viaggio si propone come un conto normale |
| Movimenti e gli ultimi movimenti in home, su tutti i conti | una spesa di gruppo pagata da me compare due volte. Il `trasferimento` si nasconde se la stessa voce ha anche una `spesa`, e la condizione sta nella query, o la paginazione conta righe che non si vedono; con un conto guardato si mostra tutto (deciso il 2026-12-22) |
| il conto guardato (`useUIStore.viewedAccountId`, `getSelectedAccount()`) | guardando il conto del viaggio, il «+» lo preseleziona |
| `countActiveAccounts()` in `lib/account.ts` | con un viaggio aperto si archivia o si elimina l'ultimo conto vero |
| `updateAccount()`, `setAccountArchived()`, `deleteAccount()` | il conto del viaggio si rinomina o si archivia da Conti, senza chiudere il viaggio |
| `defaultAccount()` in `conti/accounts-data.ts` | sul computer `/conti` può aprire il conto del viaggio |
| `saldoContiAttivi()` e «Saldo · N conti attivi» | la somma comprende il viaggio e va bene; `N` conta i soli conti veri, e la spiegazione nomina i viaggi |
| `importa` | un estratto conto importato dopo registra due volte le spese pagate con la carta: `import_key` è NULL sui movimenti scritti dall'app. L'anteprima avvisa sulle righe con stesso conto, verso e importo di un movimento di viaggio, dal giorno prima (il fuso) a tre giorni dopo (la registrazione della banca): `likelyTripTwins()`. In partenza quelle righe si saltano, e una casella le tiene |
| `updatePreferences()` | cambiando valuta del profilo gli importi convertiti diventano falsi. Con un viaggio aperto si rifiuta, spiegando perché |
| `delete_current_user()` | le tabelle nuove non si cancellano. Ordine: movimenti, quote, spese, persone, conti, viaggi, categorie. La migration precedente che la definisce riceve la sua guardia |
| `esporta/archivio/route.ts` | l'archivio completo non è completo |

`deleteCategory()` si ferma già se la categoria ha movimenti. Sotto c'è una seconda difesa:
eliminandola comunque, i movimenti di viaggio restano senza categoria invece di sparire in
cascata, e la voce ha `set null (category_id)`.

Una **ricevuta** non si allega a un movimento di viaggio, dall'action e dal database: il
movimento rinasce a ogni modifica della spesa, e il file resterebbe orfano.

Restano visibili i filtri: guardando il conto della carta in home, la mia parte
non è fra le Spese, perché esce dal conto del viaggio. È la regola di sempre («il
filtro guarda l'origine»), e la pagina del viaggio lo dice.

## 7. Chi deve a chi

Dalle posizioni nette, non dai singoli debiti: chi è più sotto paga chi è più
sopra, finché tutti sono a zero. Con N persone bastano al più N−1 pagamenti. A
parità decide l'ordine dei partecipanti, così l'elenco non cambia a ogni apertura.

## 8. Tappe e cose da fare

Non toccano conti, posizioni né budget. Le cose da fare sono i **promemoria** della #312
(`20261127_trip_tasks.sql`): da ricordare, con una data facoltativa, oppure regali, con la
persona. Le tappe sono della #319 (`20261128_trip_stops.sql`), il mezzo della #326
(`20261129_trip_stop_mode.sql`), il punto sulla mappa della #320
(`20261130_trip_stop_point.sql`), i voli della #340 (`20261201_trip_flights.sql`), l'ordine scelto
trascinando della #345 (`20261202_trip_order.sql`), il verso dei regali e le persone a cui si fanno della
#372 (`20261203_trip_gifts.sql`), i posti da vedere della #378 (`20261204_trip_sights.sql`)
e il loro punto (`20261205_trip_sight_point.sql`).

```sql
trip_stops     id, user_id, trip_id, place varchar(80), start_date, end_date,
               lodging varchar(120) null,
               arrival_mode varchar(10) null,  -- treno | aereo | autobus | auto | traghetto | piedi
               arrival varchar(120) null, notes varchar(1000) null, created_at,
               latitude numeric(7,5) null, longitude numeric(8,5) null,  -- insieme o nessuno
               country varchar(2) null  -- la sigla del paese del punto

trip_flights   id, user_id, trip_id, created_at,
               from_place varchar(80), from_latitude, from_longitude, from_country,  -- come trip_stops
               to_place varchar(80), to_latitude, to_longitude, to_country,
               departs_at timestamp, arrives_at timestamp,  -- senza fuso: le ore del posto
               flight_number varchar(10) null, notes varchar(1000) null

trip_sights    id, user_id, trip_id, stop_id, name varchar(120),
               day date null,          -- uno di quelli della tappa; NULL = da decidere
               visit_time time(0) null, notes varchar(1000) null, seen boolean, created_at,
               position integer null,  -- come trip_tasks
               latitude numeric(7,5) null, longitude numeric(8,5) null  -- insieme o nessuno

trip_tasks     id, user_id, trip_id, kind varchar(10),   -- ricordare | regalo
               title varchar(120), person varchar(50) null, due_date date null,
               done boolean, created_at,
               position integer null,  -- mai messo in ordine: sta in fondo
               leg varchar(10) null    -- andata | ritorno, solo di un regalo; NULL = non detto

gift_people    id, user_id, name varchar(50), created_at  -- unico per utente, maiuscole a parte
```

- L'ordine delle tappe è quello delle date: nessuna `position` da tenere allineata. **Riordinarle** (#345)
  vuol dire scrivere giorni nuovi, tutti insieme: ognuna tiene le sue notti, e i giorni liberi restano dov'erano.
- Una data fuori dal viaggio si segnala e non si vieta: un volo parte il giorno
  prima.
- **Il mezzo** (`arrival_mode`, #326) ha un `check`; NULL = non detto, mai un default. Il testo libero
  `arrival` resta accanto. I valori stanno anche in `STOP_MODES` e nel LEGGIMI dell'archivio.
- **Il punto** (#320) lo sceglie chi scrive la tappa, dai posti trovati. NULL = non è sulla mappa, e
  la migration non prova a indovinare quelli delle tappe che ci sono già: un nome da solo non dice
  quale. Mezzo punto lo rifiutano un `check` e `isStorablePoint()`.
- **Il verso di un regalo** (`leg`, #372) non ha un default e la migration non lo indovina: quelli scritti
  prima sono «da smistare».
- **`gift_people` è dell'account, non di un viaggio**, e non è `trip_people`: chi riceve un regalo non
  divide le spese. Il regalo tiene il testo del nome, senza chiave esterna: togliere una persona
  dall'elenco non cambia ciò che è già scritto.
- **Un posto** (#378) è di una tappa, e se ne va con lei. Il suo giorno segue la tappa: se si sposta, si
  sposta; se si allunga o si accorcia resta dov'è, o torna da decidere quando il giorno non c'è più. L'ora
  non mette in ordine. Il suo punto si sceglie fra quelli trovati; NULL = non è sulla mappa.
- **Un volo** (#340) non è legato a una tappa: il suo posto lo dicono le date. **Lo scalo** non si
  scrive: sono due voli di seguito dallo stesso posto, a meno di 24 ore. L'arrivo può venire prima
  della partenza, sull'orologio: un `check` rifiuta solo ciò che nessun fuso spiega.
- «Registra la spesa» compila il pannello e basta. Tappa e spesa non si legano: due
  righe collegate chiederebbero cosa succede all'una quando si elimina l'altra.
