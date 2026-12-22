# Scheda — Viaggi

> #303. Si usa **dopo** `docs/design/zen-glass-v2.md`, che ha la precedenza su
> tutto ciò che qui non è detto. I rimandi «v2 §n» e «Dn» puntano a quel file.
> Il riferimento visivo sono i canvas approvati di Conti, Obiettivi e del
> pannello del movimento: stessi materiali, stessa riga, stessa lista.
> La pagina è nuova: non c'è un «oggi» da cui partire.
> **Mockup approvato da Jomar il 2026-12-22**: canvas «Seichi · Viaggi (#304)» su
> Claude Design. Per «Nuova spesa» ha scelto la **A**; le tavole **B** (5 e 19)
> restano nel canvas come confronto e non si costruiscono. Le tavole della mappa a
> tutto schermo (22-24) sono nate con l'approvazione, dalla sua richiesta di avere
> più modalità, e si guardano prima della #320. Come si muovono i soldi:
> `docs/progetti/viaggi/modello.md`.

---

## 1. A cosa serve

Si apre per tre ragioni, in quest'ordine di frequenza:

1. **Registrare una spesa appena fatta**, in piedi, con una mano, spesso con la
   rete lenta. È il gesto principale e decide tutto il resto.
2. **Sapere a che punto si è col gruppo**: devo io o mi devono, e quanto.
3. **Pareggiare**, di solito una volta, alla fine.

## 2. Un viaggio (telefono, 414 px)

Sotto l'intestazione un selettore a tre voci: **Spese**, **Budget**, **Tappe**. Si
apre sempre su Spese, il gesto più frequente. Una voce compare quando il suo pezzo
esiste: con la sola #305 il selettore non c'è.

Spese, dall'alto in basso:

- **Intestazione**: il nome del viaggio, sotto le date e i partecipanti in testo
  secondario. Un comando solo: «Modifica».
- **Il vetro** (D12) porta la **mia posizione**, l'unica cosa che si cerca al
  volo: etichetta «Devi al gruppo» oppure «Ti devono», e la cifra. L'importo è
  neutro, senza segno: la direzione la dicono le parole. A zero: «Siete pari».
- **Due numeri accanto**, senza superficie: «Speso dal gruppo» e «La tua parte».
- **Per pareggiare**: una riga per pagamento («Tu → Anna», «Marco → Anna»), con
  l'importo. Toccare una riga in cui ci sono io apre il rimborso già compilato.
- **Spese del gruppo**, un foglio solo per giorno (D3). Il titolo dice «del
  gruppo» perché «Spese» da sola, nell'app, è la mia parte. Titolo la nota o la categoria;
  sotto «Pagato da Anna · in 3»; a destra l'importo in euro e, sotto, quello
  d'origine. La cifra è l'intera spesa, non la mia parte.
- **Chiudi il viaggio**: una `CommandRow` in fondo, attiva solo da pari; altrimenti
  dice quanto manca.

## 3. Nuova spesa

Un pannello, come il movimento (30d), con lo stesso tastierino.

- **Primo passo, l'importo**, nella valuta del viaggio, con gli euro sotto che si
  aggiornano mentre si scrive. Un tocco sulla valuta passa all'altra, per il volo
  pagato in euro.
- **Secondo passo**, già compilato perché di solito basti «Salva»:
  - **Chi ha pagato**: io, di partenza.
  - **Da quale conto**: solo se pago io; l'ultimo usato nel viaggio.
  - **Per chi**: gli stessi dell'ultima spesa; la prima volta tutti. Accanto, la
    parte di ognuno («€ 20,00 a testa»).
  - Categoria, data, nota.
  - **Importo in euro**: modificabile, per scrivere l'addebito vero della carta.
- **Gli euro proposti dicono da dove vengono**, in testo secondario: «dai tuoi
  contanti», «come l'ultima spesa», «cambio di oggi». Senza niente da proporre, il
  campo degli euro è vuoto e lo si compila.

Chi ha pagato e per chi sono due file di chip coi nomi (la **A**, scelta il
2026-12-22). Scartata la **B**, una riga per persona con un segno per «ha pagato» e
uno per «partecipa»: più lunga, e con gli importi diversi le colonne si stringono.

**Quote diverse** (#303, decisione 6). Sotto «Per chi» un selettore, «Parti uguali»
di partenza oppure «Importi diversi»: ogni partecipante ha un campo, nella valuta
della spesa, con gli euro accanto. Finché la somma non fa l'importo il bottone è
spento e una frase dice quanto manca o avanza («Mancano JPY 1.000 da assegnare»).

### Ho cambiato dei soldi

Un comando della pagina del viaggio, «Ho cambiato dei soldi», per l'agenzia e per
il prelievo. Due importi, perché sono quelli scritti sulla ricevuta:

- **«Quanto hai dato»**, in euro, commissioni comprese, e da quale conto;
- **«Quanto hai ricevuto»**, con la sua valuta, e in quale conto stanno i contanti.

Sotto, il cambio vero che ne risulta: «1 € = 160 JPY». Un cambio già scritto è una riga
fra le voci del viaggio, «Soldi cambiati», e da lì si corregge. Nella pagina del viaggio
una riga dice quanti contanti restano («JPY 24.000», € 150,00), una per valuta.

### Il budget del viaggio (#312)

- **Prima di partire** il vetro porta «Il tuo budget» e, sotto, «Non assegnato».
  Poi le voci, ognuna «in tutto» o «al giorno» («€ 25,00 al giorno · 14 giorni»), e
  «Trasferisci nel conto viaggio», che apre il trasferimento già compilato.
- **In viaggio** il vetro porta «Puoi spendere al giorno», arrotondato per difetto al
  centesimo, o la somma dei giorni supererebbe il budget. Sotto, «Ti restano» con
  la barra; poi una riga con la barra per voce (D23), con lo speso a destra.
- **Una voce libera** non ha uno speso: al posto della cifra un trattino.
- **«Fuori dal piano»** compare solo quando ha qualcosa dentro.

### Tappe, mappa e cose da fare (#319, #320)

- **La mappa** in cima, con le tappe numerate; l'attribuzione resta visibile. Senza
  mappa la pagina comincia dall'elenco e non manca niente.
- **A tutto schermo** la mappa ha due scelte, come Google Maps, e sono distinte:
  - **Tipo di mappa**, dal bottone dei livelli: Mappa, Satellite, Rilievo, Trasporti.
    Resta quello scelto, anche la volta dopo.
  - **Come ti sposti**, toccando una tappa: Mezzi, Auto, A piedi, dalla tappa
    precedente. «Indicazioni in Google Maps» apre il percorso là: Seichi non calcola
    strade né orari.
- **Le tappe**: numero, posto, date, dove si dorme, come ci si arriva. Quella di
  oggi ha il numero pieno.
- **Da fare**: la casella (D19), il titolo, la scadenza; ciò che è fatto scende.
- **Una tappa** è un pannello: «Apri in Google Maps» e «Registra la spesa dell'alloggio»,
  che apre la spesa con nome e data già scritti.

## 4. L'elenco, e gli ingressi

- **Viaggi**: in corso sopra, chiusi sotto. Ogni riga: nome, date, la mia
  posizione. Vuoto: una frase e «Nuovo viaggio».
- **Nuovo viaggio**: nome, date, valuta, partecipanti (solo un nome, nessun
  account). Io ci sono già. Poi **da quale conto paghi**: uno che c'è, oppure «Un
  conto nuovo, solo per il viaggio», con il suo nome.
- **Sul computer**: voce nella barra laterale; da 1280 il viaggio sta accanto
  all'elenco (D21).
- **Sul telefono** la barra in basso è piena. A viaggio in corso la home ha una
  riga con la mia posizione e «Aggiungi spesa». Da `/conti` una sezione «Viaggi»,
  sempre.

## 5. Stati

- **Lettura fallita**: `LoadError`, mai la schermata vuota.
- **Salvataggio lento o fallito**: il pannello resta aperto con tutto ciò che è
  stato scritto, e lo dice.
- **Viaggio chiuso**: si legge, non si scrive; «Riapri» in fondo.

## 6. Parole

| si dice | non si dice | perché |
|---|---|---|
| la tua parte | quota, share | è così che se ne parla a tavola |
| ti devono / devi al gruppo | saldo, credito, debito | «Saldo» nell'app è un'altra cosa |
| rimborso | entrata | non è un guadagno |
| il cambio vero | tasso effettivo | lo capisce chi esce da un'agenzia |
| spese del gruppo | spese | «Spese» nell'app è la mia parte |
| importi diversi | quote personalizzate | dice che cosa si scrive |
| siete pari | saldato | si legge senza sapere di contabilità |
| Spese (la mia parte) | spese totali | regola del glossario |

L'inglese nasce insieme all'italiano. I nomi dei partecipanti entrano in frasi
senza articolo né accordo («Pagato da Anna»).

## 7. Dati per i mockup

Un importo estero ha il codice davanti («JPY 10.200»), come il simbolo in
`formatMoney()`.

«Giappone», 3–16 novembre, valuta yen, carta a 1 € = 170 JPY, partecipanti Tu, Anna, Marco.
Le cinque spese e tutti i totali sono nel «caso di prova» di `modello.md`, § 2:
gruppo € 740,00, la tua parte € 260,00, **devi al gruppo € 150,00**. Viaggio
chiuso: «Lisbona», 2–5 maggio, pari.

Importi diversi, per la stessa cena: Tu 2.550, Anna 5.100, Marco 2.550 JPY, cioè
€ 15,00, € 30,00 e € 15,00. Il budget è quello della #312: 900,00, di cui 810,00
assegnati; al 5 novembre spesi 260,00, ne restano 640,00, e per il cibo € 26,66 al
giorno (320,00 in 12 giorni). Le tappe: Tokyo 3–8, Kyoto 8–13, Osaka 13–16.

I contanti: 200,00 € dati per 32.000 JPY; dopo una spesa da 8.000 JPY restano
24.000 JPY, cioè € 150,00. Per la seconda valuta, uno scalo in Cina: un pranzo da
120,00 CNY, € 16,00.

## 8. Le tavole da consegnare

| # | pagina | larghezza | tema | stato |
|---|---|---|---|---|
| 1 | il viaggio | telefono 414 | chiaro | i dati del § 7 |
| 2 | il viaggio | telefono 414 | scuro | come la 1 |
| 3 | nuova spesa, importo | telefono 414 | chiaro | 10.200 JPY, € 60,00 sotto |
| 4 | nuova spesa, **A** | telefono 414 | chiaro | paga Tu, in tre |
| 5 | nuova spesa, **B** | telefono 414 | chiaro | come la 4 |
| 6 | rimborso | telefono 414 | chiaro | Tu → Anna, € 150,00 |
| 7 | elenco | telefono 414 | chiaro | Giappone in corso, Lisbona chiuso |
| 8 | elenco | telefono 414 | chiaro | nessun viaggio |
| 9 | home | telefono 414 | chiaro | la riga del viaggio in corso |
| 10 | Conti | telefono 414 | chiaro | la sezione «Viaggi» |
| 11 | il viaggio | computer 1440 | chiaro | accanto all'elenco |
| 12 | ho cambiato dei soldi | telefono 414 | chiaro | 200,00 € per 32.000 JPY |
| 13 | il viaggio | telefono 414 | chiaro | con i contanti rimasti e la spesa in CNY |
| 14 | nuovo viaggio | telefono 414 | chiaro | con il conto nuovo da cui si paga |
| 15 | budget | telefono 414 | chiaro | prima di partire |
| 16 | budget | telefono 414 | chiaro | in viaggio, il 5 novembre |
| 17 | budget, una voce | telefono 414 | chiaro | al giorno |
| 18 | nuova spesa, **A** | telefono 414 | chiaro | importi diversi, tutto assegnato |
| 19 | nuova spesa, **B** | telefono 414 | chiaro | importi diversi, ne manca un pezzo |
| 20 | tappe | telefono 414 | chiaro | con la mappa e le cose da fare |
| 21 | una tappa | telefono 414 | chiaro | Kyoto |
| 22 | la mappa a tutto schermo | telefono 414 | chiaro | Kyoto scelta, «Mezzi» |
| 23 | il tipo di mappa | telefono 414 | chiaro | Satellite |
| 24 | il tipo di mappa | telefono 414 | chiaro | Trasporti |

## 9. I controlli, con la risposta

- **Con quante mosse si registra la cena pagata da me per tre?** Aperto il
  pannello, due oltre all'importo: «Continua» e «Salva spesa». Vale se la categoria
  proposta è quella giusta (l'ultima usata nel viaggio); se no sono due in più.
- **Si capisce se devo o se mi devono, senza un colore?** Sì: lo dicono le parole
  sopra la cifra, che resta neutra.
- **L'importo intero e la mia parte si confondono?** Non nel viaggio: «Spese del
  gruppo» e «La tua parte». In Movimenti sì, un po': vedi sotto.
- **Si capisce che il cambio dei contanti lo decide la ricevuta?** Sì: si scrivono
  due importi, e il cambio compare sotto come risultato, senza un campo.
- **Un nome lungo e sei cifre in valuta stanno sulla riga?** Nella lista sì, il
  titolo si tronca. Sul tastierino a 76 px no: oltre le cinque cifre la cifra deve
  rimpicciolirsi.

**In Movimenti** (deciso il 2026-12-22, dalla tavola 9). Una spesa di gruppo pagata
da me scrive due movimenti (`modello.md`, § 2): il trasferimento intero e la mia
parte. Su tutti i conti si mostra solo la mia parte, «Musei − € 20,00»; guardando il
conto da cui ho pagato si vedono i € 40,00 usciti da lì, o il suo saldo non si
spiegherebbe. Se non partecipo la mia parte non c'è, e il trasferimento si mostra.
