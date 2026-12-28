# Viaggi — da qui si comincia

> Guida per la sessione di Claude che costruisce la funzione Viaggi (#303).
> `CLAUDE.md` e `.claude/rules/` valgono sempre; qui c'è solo ciò che è proprio
> di questo progetto.

## Cosa stai costruendo, e per chi

Jomar viaggia in gruppo, in un paese con un'altra valuta. Le spese le paga ora
uno ora l'altro. Vuole registrarle in Seichi in pochi tocchi, sapere in ogni
momento **chi deve quanto a chi**, e ritrovare nel suo budget **solo la sua
parte**: di una cena da 60 € per tre, 20.

Accanto ai soldi vuole il budget del viaggio, le tappe con le cose da fare e una
mappa (chiesto il 2026-12-22). Il valore di Seichi resta il legame con conti, spese
e budget veri: quando una scelta è in dubbio, vince quella che tiene giusti quei
numeri, e tappe e mappa vengono dopo i soldi.

## Dove sta ogni cosa

| dove | cosa ci trovi | quando |
|---|---|---|
| issue **#303** | le decisioni confermate o ancora aperte, e i pezzi come sotto-issue | sempre, per prima: lo **stato** è solo lì |
| la sotto-issue del pezzo | obiettivo, confini, criteri di accettazione | sempre |
| [`modello.md`](modello.md) | come si muovono i soldi, lo schema, le invarianti, i punti del codice da toccare | per ogni pezzo che scrive codice |
| [`docs/design/schede/viaggi.md`](../../design/schede/viaggi.md) | le schermate, le parole, i dati d'esempio, le tavole | per il mockup e per l'interfaccia |
| [`docs/design/schede/viaggi-movimento.md`](../../design/schede/viaggi-movimento.md) | come si muovono tappe e mappa, il mezzo, il 3D: misure, codice di riferimento, trappole | per la #326 e la #320 |
| [`ricerca.md`](ricerca.md) | perché le alternative sono state scartate, con le fonti | solo se una decisione si riapre |

Questi file descrivono il progetto, non l'avanzamento. Se il codice di oggi
contraddice un file, ha ragione il codice: correggi il file nella stessa PR.

## Come si parte

1. Leggi la #303. Se nella tabella delle decisioni ce n'è una senza conferma che
   tocca il tuo pezzo, chiedila a Jomar **prima** di lavorare, tutte in un
   messaggio solo e con la tua raccomandazione. Il conto collegato e «solo la mia
   parte» reggono lo schema: cambiarli dopo la migration vuol dire rifarla.
2. Prendi la prima sotto-issue aperta, nell'ordine della #303, e leggi i file che
   nomina.
3. Di' a Jomar in poche righe cosa farai e cosa resta fuori, poi procedi senza
   aspettare: si aspetta solo ai cancelli qui sotto.

## I cancelli

In questi punti ti fermi e aspetti Jomar, perché dopo non si torna indietro
gratis:

- **le decisioni** della #303 non confermate;
- **il mockup**, prima di scrivere interfaccia;
- **la migration in produzione**: `db push` lo lancia lui (`.claude/rules/rilascio.md`);
- **il merge**: apri la PR e chiedi. Un sì vale per quella volta.

Tutto il resto (rami, commit, database locale, PR) è tuo.

## Chi fa cosa

Sei l'orchestratore. Jomar ha chiesto che questo lavoro sia orchestrato, quindi
gli agenti di `.claude/agents/` si possono usare senza chiederglielo ogni volta.
Servono a tenere pulito il tuo contesto e a guardare con occhi nuovi, non a fare
prima: usane uno quando il pezzo è davvero separabile.

| lavoro | chi | perché |
|---|---|---|
| migration, `save_trip_expense()`, `lib/trips.ts`, le protezioni sui movimenti | **tu**, test prima | è il nucleo: ogni schermata si fida dei suoi numeri |
| una schermata o un pannello, a nucleo verde | `esecutore` | file disgiunti, contratto già fissato |
| scenari end-to-end con le controprove | `esecutore` | build lunghe, che non devono riempirti il contesto |
| «dove si usa X?», esito di una suite | `esploratore` | conclusione, non file interi |
| lettura del ramo, dopo il nucleo e prima della PR | `revisore` | non ha scritto il codice che legge |

Tre lezioni già pagate (Fase 29):

- **L'`esecutore` scrive solo nella cartella del progetto della sessione**, sui
  file elencati in `.claude/perimetro.txt`, che riscrivi tu a ogni consegna. Con
  un worktree esterno la guardia lo blocca: se pensi di usarlo, apri la sessione
  nella cartella dove sta il ramo.
- **Un'altra sessione può cambiare ramo sotto di te.** Prima di ogni commit
  controlla `git branch --show-current`.
- **Molti agenti insieme esauriscono il limite d'uso di Jomar** e lasciano tutto
  a metà. Al massimo due alla volta, su file diversi, con un commit appena un
  pezzo è verde.

### Una consegna

Un agente parte senza sapere niente di questa conversazione. Dagli ciò che
serve per decidere bene da solo:

```
Obiettivo: cosa deve poter fare Jomar alla fine, e perché conta.
Leggi: i file e le sezioni che servono (questa guida non si inoltra intera).
Scrivi in: i file, gli stessi di .claude/perimetro.txt.
Già deciso: il contratto da rispettare (firme, tipi, parole, invarianti).
Finito quando: comportamenti osservabili, e i comandi che li provano.
Interruzioni da reggere: rete lenta, doppio tocco, chiusura a metà, Indietro.
Riporta: cosa è cambiato, i comandi con il loro esito, ciò che non hai provato, i dubbi.
```

Rileggi il diff prima di accettarlo: il resoconto di un agente è
un'affermazione, il diff e i test sono la prova.

## Quando un pezzo è finito

- I criteri della sotto-issue sono spuntati, ognuno con la prova che hai visto.
- Ogni difesa ha la sua controprova: tolta la difesa, il controllo diventa rosso.
- `npx tsc --noEmit`, `npm run lint`, `npm test`, `npx supabase test db`,
  `npm run build`, `npm run audit:tokens` e la suite e2e sono verdi.
- L'app è stata guardata davvero (skill `collauda-app`), in italiano, nei due
  temi, a larghezza di telefono: build verde non vuol dire numeri giusti.
- La storia sta in `docs/storia/fase-viaggi-<pezzo>.md`, con la riga nell'indice
  (`docs/storia/README.md`). Le regole durature e le parole nuove stanno in
  `.claude/rules/viaggi.md`, quelle della mappa in `mappa.md`, dei promemoria e dei regali in
  `promemoria.md`.
- La PR dice l'ordine fra migration e deploy, e cosa resta da provare sul telefono.

A Jomar riporta l'esito, ciò che non hai potuto provare e la decisione che gli
serve. Se qualcosa è rosso, dillo per primo.

## Il repo è pubblico

Destinazione, date e compagni di viaggio di Jomar non entrano in codice, test,
commit, PR, issue o documenti. Gli esempi usano il viaggio inventato della scheda
(Giappone, Anna, Marco). Le note vere stanno in una bozza sulla board, che è
privata: non va convertita in issue.
