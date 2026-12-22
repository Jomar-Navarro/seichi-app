# Viaggi — la ricerca e le alternative

> Fatta il 2026-12-21 per la #303. Si legge solo se una decisione si riapre:
> chi costruisce un pezzo non ne ha bisogno.

⚠️ Letta dai risultati di ricerca, senza aprire ogni pagina. Molte fonti sono schede degli store o blog di chi vende un'app concorrente: indicano una direzione, non provano un numero. Le due verifiche dirette sono segnate.

**Le app che dividono le spese**

- **Splitwise**: la versione gratuita ha un tetto di circa 3-5 spese al giorno, secondo la fonte, e la conversione di valuta è a pagamento ([prezzi 2026](https://getfinny.app/blog/splitwise-pricing-2026), [recensione](https://www.moneycrashers.com/splitwise-review/)).
- **Tricount**: gratuita, più valute, spese anche senza rete; fra le lamentele, l'esportazione tolta e un viaggio perso ([App Store](https://apps.apple.com/us/app/-/id349866256), [recensioni](https://justuseapp.com/en/app/349866256/tricount-ausgaben-teilen/reviews)).
- **TravelSpend**: funziona offline, converte da sola, divide il gruppo e spalma una spesa su più giorni ([App Store](https://apps.apple.com/us/app/id1434284824)).
- **Trabee Pocket**: budget del viaggio e cambi impostati a mano; «chi paga chi» è a pagamento ([App Store](https://apps.apple.com/us/app/trabee-pocket-travel-budget/id673659438)).
- Le quote cambiano da spesa a spesa: due prendono il dolce, uno salta l'escursione ([Expensify](https://use.expensify.com/resource-center/guides/how-to-split-travel-expenses-with-friends)).
- Un difetto segnalato: l'app che dipende da una sola persona che scrive tutto ([Trip Splitter](https://apps.apple.com/us/app/id374395458)). **È il limite della scelta «inserisce solo il proprietario»**, accettato in cambio di una versione piccola.

**Le app che pianificano**

- Molti viaggiatori usano 4-5 strumenti separati che non si parlano ([wandermap](https://wandermap-azi.pages.dev/blog/trip-planning-tool-stack)); per i gruppi il foglio di calcolo resta comune ([Pilot](https://www.pilotplans.com/blog/best-trip-planner-apps)), e c'è chi ci è tornato lasciando TripIt ([Fodor's](https://www.fodors.com/community/sitemap/t-1716371.html)).
- **Conseguenza**: Seichi non aggiunge un altro pianificatore. Fa ciò che nessuna di quelle app può fare, perché non conosce il resto dei conti: legare il viaggio a **conti, spese e budget veri**.

**Il cambio**

- [Frankfurter](https://www.frankfurter.dev/docs/): gratuito, senza chiave, tassi di riferimento giornalieri con lo storico; chiede (non impone) l'attribuzione. **Verificato con una chiamata**: `/v2/rates` risponde per PHP, THB, JPY, IDR, VND e CNY; `/v1` non dà VND, e per un sabato restituisce il venerdì prima.
- Pagare «in euro» al POS o allo sportello estero (DCC) costa di più: un'indagine ha misurato fra 2,6% e 12% ([The Conversation](https://theconversation.com/travelling-abroad-dont-be-tempted-to-pay-your-way-using-your-home-currency-202795), [Bankrate](https://www.bankrate.com/credit-cards/advice/say-no-to-dynamic-currency-conversion)). Perciò l'importo in euro si deve poter correggere.

**Senza rete su iPhone**

- La Background Sync API non c'è in Safari, iOS compreso ([caniuse](https://caniuse.com/background-sync), [web-features](https://web-platform-dx.github.io/web-features-explorer/features/background-sync)): una coda si può inviare solo riaprendo l'app.
- Una web app installata ha regole di conservazione migliori di una scheda, ma non garantite ([WebKit](https://webkit.org/?p=14403), con vecchie segnalazioni di [dati persi su iOS 15](https://bugs.webkit.org/show_bug.cgi?id=237350)).

## Le alternative scartate

- **Segnare la spesa intera e i rimborsi come entrate**: il saldo torna, ma Spese,
  Entrate, budget, Disponibile e Analisi sono tutti falsi.
- **Solo un conto, senza una pagina**: partecipanti, valuta e «chi deve a chi» non
  avrebbero un posto.
- **Solo una pagina, staccata dai conti**: ogni spesa andrebbe scritta due volte,
  ed è ciò che fanno già le altre app.
- **Un tipo di movimento nuovo**: vorrebbe l'audit di ogni consumatore di
  `transactions`, per dire ciò che `spesa` e `trasferimento` dicono già.
- **Accesso condiviso**: ogni riga e ogni policy RLS ha un solo proprietario, e le
  registrazioni sono chiuse (#40).
- **Un cambio solo per tutto il viaggio**, automatico o scritto a mano: il tasso di
  riferimento non è quello della carta, e un'agenzia ne applica uno peggiore, con le
  commissioni dentro. Obiezione di Jomar: da qui il cambio ricavato dagli importi
  veri.
- **Importare le prenotazioni dalle email e gli orari dei mezzi**: esistono già, e
  chiedono servizi esterni. Tappe, cose da fare e mappa, scartate il 2026-12-21,
  sono rientrate il giorno dopo per scelta di Jomar (#319, #320).

## Idee per dopo

Quote in percentuale; una spesa spalmata su più giorni; ricevute sulle spese; una lista «prima di partire»; la cassa comune;
l'accesso degli altri partecipanti dopo la #40.
