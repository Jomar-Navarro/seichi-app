# #146 — Pianifica: dividere le entrate del mese prima di spenderle

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

Il progetto, con le parole e le misure, è la scheda `docs/design/schede/pianifica.md`. Qui c'è ciò che si è deciso scrivendo
il codice, una PR alla volta.

## PR A (#362) — la pagina, l'elenco e il pannello

### Cosa è stato deciso, e perché

- **Il telefono per primo.** L'elenco col pannello funziona a ogni larghezza, quindi la prima PR è già un prodotto
  finito; la tabella da compilare arriva dopo, dove c'è posto.
- **Nessuna migration.** Le tabelle sono nate coi viaggi. Il piano di un mese si scrive sotto RLS, e ogni action parte
  da un piano trovato per `month`: quello di un viaggio ha le sue funzioni, e da qui non si tocca.
- **Il mese sta nell'indirizzo, e quando manca lo dice il browser.** Il server è in UTC: a mezzanotte del primo del mese
  mostrerebbe per un istante quello sbagliato. Fino ad allora c'è lo scheletro.
- **Gli id li sceglie il client, uno per apertura del pannello.** Se la risposta si perde e si ritocca «Aggiungi», la
  riga resta una. Quelli di una copia derivano dal piano d'arrivo e dalla riga d'origine: due schede che copiano lo
  stesso mese non lo raddoppiano, righe libere comprese.
- **Ogni elenco di percentuali chiude a 100 da solo**, col resto maggiore: la card, e le voci. Per questo la somma delle
  voci di un tipo può stare un punto sopra o sotto la parte di quel tipo nella card.

### Trappole

- **`formatMoney()` di suo arrotonda all'euro.** La prima stesura diceva «Ti resterebbero € 575» sotto una card coi
  centesimi. L'ha trovato uno scenario che cercava la cifra scritta, non una foto: con numeri tondi sembrava giusto.
- **La scheda e le tavole dicevano due cose diverse sul totale**, e la prima stesura seguiva la scheda. Vale ciò che è
  stato approvato guardandolo: la scheda ora dice lo stesso.
- **Una lettura sul server non si fa fallire dal browser**: `page.route()` non la vede. Lo scenario apre l'anno zero, che
  è un mese scritto bene e che Postgres rifiuta.

### Come si prova

- `lib/plan.test.ts`: i numeri della scheda, tre voci uguali (33, 33, 34), senza entrate, oltre le entrate, i centesimi.
- `tests/e2e/pianifica.spec.ts`: il primo piano dall'inizio alla fine, la copia da due schede, la risposta persa, la
  lettura fallita, le due porte. In testa c'è cosa togliere per vedere rosso ciascuno.
