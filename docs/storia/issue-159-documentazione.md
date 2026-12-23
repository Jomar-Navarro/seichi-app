# #159 — documentazione: CLAUDE.md snello, la storia in docs/, un README vero

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Com'è andata (2026-11-17)

La issue, aperta il 2026-11-07, chiedeva tre cose: CLAUDE.md sotto le 600
righe senza perdere una regola, un README utilizzabile da zero, l'ordine delle
fasi allineato allo stato vero.

**CLAUDE.md l'ha già fatto la #193** (2026-11-10), per una strada un po'
diversa dalla proposta: da 573.296 a 23.115 caratteri, con la memoria in tre
livelli — il nucleo in CLAUDE.md, le regole per area in `.claude/rules/`
(caricate aprendo un file dell'area), la storia in `docs/storia/`. Uno script
ha verificato che ognuna delle 9.079 righe dell'originale stesse in uno e un
solo file, nell'ordine originale.

- La storia sta in `docs/storia/`, non in `docs/fasi/`: contiene anche le
  issue, non solo le fasi.
- Le lezioni trasversali sono la sezione «Lezioni di metodo» di CLAUDE.md, non
  un `docs/lezioni.md`: si caricano in ogni sessione, che è il punto.
- L'ordine delle fasi è la sezione «Stato» di CLAUDE.md, con la sua data; il
  vecchio Implementation Order sta in `docs/storia/ordine-delle-fasi.md`.

**Il README** era ancora quello di `create-next-app`. Ora dice cos'è Seichi,
cosa serve, come si avvia, come si prepara un progetto Supabase da zero
(migration con `db push`, URL di Auth, chiavi ES256, provider OAuth), i
comandi, il collaudo e il deploy. Le regole non le ripete: rimanda a
CLAUDE.md, `.claude/rules/` e `docs/storia/`, perché due copie divergono.

- Ogni affermazione è stata letta nel codice, non ricordata: le variabili
  d'ambiente da `process.env` e `next.config.ts`, gli indirizzi di ritorno da
  ogni `redirectTo`, i comandi della CI da `ci.yml`, la sintassi di `link`
  dalla CLI installata.
- ⚠️ Rilette, due frasi della prima stesura erano false: «il loro indirizzo di
  ritorno è `/callback`» per Google e Facebook (nella loro console va quello di
  Supabase, `…/auth/v1/callback`), e un invito a provare l'app sul database
  locale, mai provato. Corrette prima della PR.
- `.env.local` contiene anche `NEXT_PUBLIC_ANON_KEY`, che il codice non legge
  più (la chiave pubblicabile l'ha sostituita), e `SUPABASE_DB_URL`, che non è
  dell'app. Il README elenca solo le tre che servono.

**Una frase stantia trovata per strada**: l'intestazione di
`supabase/config.toml` diceva l'integrazione GitHub con *Deploy to production*
acceso, scritto il 2026-11-10; la #157 l'ha spento. Ora dice spento, e perché
le regole del file valgono lo stesso: basta riaccenderlo.

### Il secondo taglio (2026-12-23)

Dopo la #193 CLAUDE.md era risalito da 23.000 a 32.000 caratteri e 484 righe, più del
doppio delle 200 che la documentazione di Claude Code consiglia: i file lunghi vengono
seguiti peggio. Jomar ha chiesto se fosse vero, come si legge online, che coi modelli
nuovi conviene cancellare CLAUDE.md e la storia.

- **La storia non pesa**: Claude Code non la carica, la si apre quando serve.
  Cancellarla toglierebbe il perché delle decisioni senza liberare contesto.
- **CLAUDE.md sì**, e il criterio del taglio è uno: resta ciò che serve PRIMA di sapere
  quale file si aprirà. Il resto arriva da sé, aprendo un file dell'area.

Dov'è finito ogni pezzo:

| cosa | dove |
|---|---|
| lo schema, le funzioni, le invarianti | `.claude/rules/schema.md`, nuovo |
| i dettagli di errori, limiti, ambiente, sorveglianza | `.claude/rules/server.md`, nuovo |
| quattro parole dei viaggi | `.claude/rules/viaggi.md` |
| l'indice della storia | `docs/storia/README.md`, nuovo |
| «Stato» | la board; l'ultima versione in `ordine-delle-fasi` |
| stack, accesso, l'albero delle cartelle | tolti: erano già in `pwa.md`, `auth.md`, `stili.md` e nel README |

- **I numeri delle regole e delle lezioni sono rimasti gli stessi**: il codice li cita
  («lezione 8», «regola 10»).
- **Una regola d'area non arriva sempre**: la caricano Read, Edit e Write su un file
  dell'area, e dalla shell solo la lettura di un file alla volta (`cat`, `head`, `grep`),
  senza pipe né redirezioni; `sed -i` no. Più roba si sposta nelle regole, più questo
  conta, ed è la regola 2 di «Prima di scrivere codice». La prima stesura diceva che dalla
  shell non arrivano mai: era falso, e l'ha trovato la revisione.
- Uno script ha cercato nel nuovo insieme ogni termine tecnico del vecchio file: aveva
  perso `store/useUIStore.ts`; rileggendo mancavano anche gli export non async da
  `"use server"`. Rimessi.
