# #332 — La CI divisa in parti

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

Fino al 2026-12-23 il job `e2e` faceva tutto in fila su una macchina: database, pgTAP, build, browser
e 286 scenari, due alla volta. Undici-tredici minuti a giro, quasi tutti di scenari.

### Com'è adesso

| job | cosa fa | secondi |
|---|---|---|
| `verifica` | come prima: tipi, lint, test unitari, build, audit | 57-83 |
| `database` | le migration da zero, pgTAP, `types/database.ts`: una volta sola | 59-74 |
| `scenari 1/5` … `5/5` | ognuno col suo database, la sua build e un quinto degli scenari | 184-274 |
| `e2e` | riassume `database` e `scenari` | 3 |

Dal primo job all'ultimo 274, 265, 274 e 288 secondi, in quattro giri del 2026-12-24.

### Le decisioni

- **Macchine in più, non worker in più.** Su una macchina più carica gli scenari del movimento cadono
  per i tempi. Dividendo, ognuno gira col carico di prima. Il lavoro totale cresce di circa il 9% sugli
  stessi 286 scenari, e il più lento sta a 16 s su un limite di 90.
- **`e2e` è un riassunto, e i nomi richiesti non cambiano.** Pretendere le parti una per una vorrebbe
  dire aggiornare la protezione di `master` ogni volta che se ne aggiunge una.
- **Ogni parte si fa la sua build.** Costa una ventina di secondi; passarsela farebbe aspettare tutte
  le parti a quella che la fa.
- **Il costo.** Un giro tiene sette macchine insieme invece di due, per ventidue minuti di macchina
  invece di tredici. Su un repo pubblico non si pagano. Il piano gratuito ne dà venti alla volta: due
  PR insieme ci stanno, la terza aspetta.

### Perché cinque, e perché `telefono` è in fondo

La issue proponeva quattro parti, e l'ultima restava sempre indietro: 185, 202, 237 e 210 s di scenari
contro i 137-184 delle altre. `--shard` divide per numero di scenari e non per durata, e li prende in
quest'ordine: progetto, opzioni di avvio, file. Quelli della mappa chiedono WebGL via software, quindi
vanno in coda a `telefono`; subito dopo veniva `desktop`, con altri cinque della mappa. I più lenti
stavano tutti insieme.

| | la parte più lenta, prevista | dal primo job all'ultimo, misurato |
|---|---|---|
| quattro parti | 203 s | 307, 308, 340, 327 s |
| quattro, `telefono` in fondo | 184 s | non provato |
| cinque | 170 s | 309 s |
| **cinque, `telefono` in fondo** | **154 s** | **274, 265, 274, 288 s** |

La previsione è la media su quattro giri, con la composizione vera delle parti (`--list`) e le durate
misurate in CI. Il 309 da solo avrebbe ingannato: con quella composizione l'ultima parte va da 147 a
190 s secondo la macchina che capita, più della differenza da misurare. Per questo il confronto è stato
rifatto con due giri nello stesso momento, 327 contro 274. In tutto i due gruppi non si toccano: 307-340
con quattro parti, 265-288 con cinque e `telefono` in fondo.

Ogni parte spende 80-120 secondi a prepararsi: aggiungerne altre rende sempre meno.

Scartate:

- **`PWTEST_SHARD_WEIGHTS`**, che dà un peso a ogni parte: è una variabile interna di Playwright.
- **Una parte «mappa» scelta per nome, e le altre col resto**: sono due elenchi da tenere complementari,
  e uno scenario fuori da entrambi non girerebbe più, in verde. `--shard` li copre tutti da sé.

### Trovato per strada

- **Il database che ogni tanto non parte.** Una parte è caduta su «Supabase locale»: `failed to bind host
  port 0.0.0.0:54322/tcp: address already in use`. Linux dà alle connessioni in uscita una porta fra
  32768 e 60999, e quelle di `supabase/config.toml` stanno lì in mezzo. Chi prende la 54322 la tiene per
  un altro minuto dopo aver chiuso, e Docker non riesce ad aprirla. Mentre il database parte ne sono
  impegnate circa 180 (una misura sola), e Linux comincia dalle pari, che sono 14.116: la 54322 è una di
  quelle. A conti fatti fallisce un avvio su ottanta, e con sei avvii per giro sarebbe un giro rosso su
  quattordici, per niente. Il primo passo dei due job riserva 54320-54329: il kernel le salta, Docker le
  prende lo stesso. Scartati un secondo tentativo alla cieca, che nasconderebbe anche gli altri guasti, e
  porte diverse in `config.toml`, che toccherebbero lo sviluppo in locale.
- **`apt`.** `playwright install --with-deps` scaricava a ogni giro 55 MB di caratteri e codec. Il
  2026-12-23 sono arrivati a 78 kB/s: dodici minuti fermi, venticinque in tutto. I runner hanno già le
  librerie dei due browser. Senza, e con `--only-shell` che salta il Chrome con la finestra, il passo
  dura 5-9 s invece di 18-37.
- **Il registro delle immagini.** In due giri su ventitré Amazon ha rifiutato i download («Data limit
  exceeded») e la CLI è passata da sola a GitHub, con quindici secondi persi. Non si è toccato niente:
  la variabile che sceglie il registro toglie il ripiego.
- **L'audit della cache guardava una build sola.** `npm run build` mette i file in
  `/_next/static/chunks/`, Vercel e la build dei test in `/_next/static/immutable/`. Un'esclusione scritta
  solo per la prima cartella lascia verde `verifica` e rimette la libreria della mappa (959 KB) nel
  precache di ogni telefono. Ora l'audit gira su tutte e due.
- **`watchLibrary` perdeva la libreria.** La issue proponeva di guardare il nome del file prima del corpo,
  ma al banco non cambiava niente: a perdersi era il pezzo grosso, che ha per nome una sigla. Quando la
  pagina cambia il browser butta i corpi delle risposte, e la libreria passava per un file qualunque:
  «chi non apre una mappa non la scarica» poteva restare verde anche scaricandola. Ora si segnano gli
  indirizzi chiesti, e i file si rileggono dal server.

### Le controprove

| cosa si è rotto apposta | cosa è successo |
|---|---|
| lo scheletro del viaggio scarica la mappa senza chiedersi se serve | cade il suo scenario e solo quello; `e2e` rosso, merge bloccato con `verifica` e `Vercel` verdi, e il referto è quello della parte caduta |
| `e2e` senza `always()` | il job salta, e la PR si poteva mergiare con due parti rosse |
| un giro annullato a mano | `e2e` parte lo stesso ed è rosso |
| lo stesso, con `!cancelled()` al posto di `always()` | `e2e` risulta annullato, che è fra i falliti e non fra i saltati. Un commento del workflow diceva che sarebbe stato verde |
| la parte caduta rilanciata da sola («Re-run failed jobs») | ripartono lei ed `e2e`, e il referto nuovo si affianca al primo |
| il riassunto con undici combinazioni di esiti, in locale | verde solo se sono tutti `success` |
| una parte oltre il totale (`--shard=5/4`) | Playwright si ferma |
| una connessione in uscita che prende la 54322, scelta dal kernel | senza riserva il messaggio del giro caduto, anche a connessione chiusa; con la riserva il database parte |

In ognuno dei giri a cinque parti gli scenari eseguiti sono 286 su 286, nessuno due volte (confronto con
l'ultimo giro intero).
