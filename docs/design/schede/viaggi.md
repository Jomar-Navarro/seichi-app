# Scheda — Viaggi

> #303. Si usa **dopo** `docs/design/zen-glass-v2.md`, che ha la precedenza su
> tutto ciò che qui non è detto. I rimandi «v2 §n» e «Dn» puntano a quel file.
> Il riferimento visivo sono i canvas approvati di Conti, Obiettivi e del
> pannello del movimento: stessi materiali, stessa riga, stessa lista.
> La pagina è nuova: non c'è un «oggi» da cui partire. Dove le strade sono due,
> la scheda le chiama **A** e **B** e chiede una tavola per ciascuna.
> **Mockup da approvare.** Come si muovono i soldi:
> `docs/progetti/viaggi/modello.md`.

---

## 1. A cosa serve

Si apre per tre ragioni, in quest'ordine di frequenza:

1. **Registrare una spesa appena fatta**, in piedi, con una mano, spesso con la
   rete lenta. È il gesto principale e decide tutto il resto.
2. **Sapere a che punto si è col gruppo**: devo io o mi devono, e quanto.
3. **Pareggiare**, di solito una volta, alla fine.

## 2. Un viaggio (telefono, 414 px)

Dall'alto in basso:

- **Intestazione**: il nome del viaggio, sotto le date e i partecipanti in testo
  secondario. Un comando solo: «Modifica».
- **Il vetro** (D12) porta la **mia posizione**, l'unica cosa che si cerca al
  volo: etichetta «Devi al gruppo» oppure «Ti devono», e la cifra. L'importo è
  neutro, senza segno: la direzione la dicono le parole. A zero: «Siete pari».
- **Due numeri accanto**, senza superficie: «Speso dal gruppo» e «La tua parte».
- **Per pareggiare**: una riga per pagamento («Tu → Anna», «Marco → Anna»), con
  l'importo. Toccare una riga in cui ci sono io apre il rimborso già compilato.
- **Le spese**, un foglio solo per giorno (D3). Titolo la nota o la categoria;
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

**A**: chi ha pagato e per chi sono due file di chip coi nomi. **B**: una riga per
persona, con un segno per «ha pagato» e uno per «partecipa».

### Ho cambiato dei soldi

Un comando della pagina del viaggio, «Ho cambiato dei soldi», per l'agenzia e per
il prelievo. Due importi, perché sono quelli scritti sulla ricevuta:

- **«Quanto hai dato»**, in euro, commissioni comprese, e da quale conto;
- **«Quanto hai ricevuto»**, con la sua valuta, e in quale conto stanno i contanti.

Sotto, il cambio vero che ne risulta: «1 € = 160 JPY». Nella pagina del viaggio
una riga dice quanti contanti restano («24.000 JPY · € 150,00»), una per valuta.

## 4. L'elenco, e gli ingressi

- **Viaggi**: in corso sopra, chiusi sotto. Ogni riga: nome, date, la mia
  posizione. Vuoto: una frase e «Nuovo viaggio».
- **Nuovo viaggio**: nome, date, valuta, partecipanti (solo un nome, nessun
  account). Io ci sono già.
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
| siete pari | saldato | si legge senza sapere di contabilità |
| Spese (la mia parte) | spese totali | regola del glossario |

L'inglese nasce insieme all'italiano. I nomi dei partecipanti entrano in frasi
senza articolo né accordo («Pagato da Anna»).

## 7. Dati per i mockup

«Giappone», 3–16 novembre, valuta yen, carta a 1 € = 170 JPY, partecipanti Tu, Anna, Marco.
Le cinque spese e tutti i totali sono nel «caso di prova» di `modello.md`, § 2:
gruppo € 740,00, la tua parte € 260,00, **devi al gruppo € 150,00**. Viaggio
chiuso: «Lisbona», 2–5 maggio, pari.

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

## 9. Da controllare guardando le tavole

- Con quante mosse si registra la cena da 10.200 JPY pagata da me per tre? Oltre
  all'importo, l'obiettivo è due tocchi.
- Si capisce in un secondo se devo o se mi devono, senza un colore a dirlo?
- L'importo intero e la mia parte si confondono da qualche parte?
- Si capisce che il cambio dei contanti lo decide la ricevuta, non l'app?
- Un nome lungo e un importo a sei cifre in valuta stanno sulla riga a 414 px?
