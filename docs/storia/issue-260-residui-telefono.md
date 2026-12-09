# #260 — residui dal telefono: la barra in basso e l'icona sumi

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

Due residui della Fase 30 (#225) visti sull'iPhone in produzione, dopo #242 e
#247 (2026-12-08).

### La barra in basso

**Il difetto.** Con la #242 la barra era passata da
`bottom: env(safe-area-inset-bottom)` a `calc(24px + env(safe-area-inset-bottom))`.
I 24 del canvas sono misurati da un telefono senza safe area; sommati ai 34 di
un iPhone con l'indicatore Home facevano 58, e la barra galleggiava a metà. Lo
stesso commit aveva tolto il velo sfocato sotto la barra, e il contenuto si
leggeva nitido fra i lati della barra e il bordo.

**La correzione** (`components/UI/BottomNav.tsx`):

- `NAV_BOTTOM = max(24px, calc(env(safe-area-inset-bottom) - 10px))`: 24 dal
  bordo vero dello schermo. L'indicatore occupa solo i 13 px più in basso,
  quindi la barra gli sta sopra, lontana dal gesto: è ciò che chiedeva la #86,
  che la vedeva a filo, dietro l'indicatore. Dove la safe area è più alta di
  34, la barra sale con lei.
- Il velo torna, sotto la barra (z 39): 120 px dal bordo, `backdrop-blur-2xl`,
  sfumato con una maschera verso `--background-secondary`, come il velo di
  prima: il sumi pieno in scuro, in chiaro un beige appena più scuro del fondo
  in basso, che sotto la sfocatura non fa banda. È fermo, quindi per il movimento ridotto non
  c'è niente da dichiarare, e il commento lo dice.
- I margini in fondo alle pagine (`pb-34`/`pb-36` più la safe area del layout)
  non sono cambiati: abbassando la barra lo spazio libero cresce (da 64 a 98 px
  fra l'ultimo contenuto e la barra, in home). Il contenuto resta
  raggiungibile; se il vuoto pesasse, i margini sono da ridurre in tutte le
  pagine insieme.

**Collaudo.** Build di produzione, account di prova usa e getta (skill
`collauda-app`), 414 px, due temi, home, `/analisi` e `/conti`. La safe area
di un iPhone si emula in Chromium con
`Emulation.setSafeAreaInsetsOverride` via CDP (bottom 34): verificato che
`env(safe-area-inset-bottom)` valesse davvero 34 prima di credere alle misure,
perché con la formula nuova 24 esce sia a 34 sia a 0. Controprova su master:
58 dal bordo, nessun velo. Sul branch: 24, velo da 120. Poi Jomar
sull'iPhone, dall'anteprima di Vercel: va bene.

### L'icona: perché sumi

Sulla Home in modalità scura l'icona dell'ensō restava su fondo crema, l'unica
chiara fra le icone scure.

**Cosa permette iOS.** Nessun modo documentato di dare a un'app web una
variante scura: le icone scure, trasparenti e colorate sono un formato delle
app native. Una prova su iPad riportata in rete dice che iOS prende il primo
`apple-touch-icon` e ignora `media`. Fonti: il thread «iOS 26/MacOS 26 - PWA
App Icons: Dark, Clear, Tinted Appearance» dei forum per sviluppatori Apple,
senza risposta ufficiale, e le issue #116 e #118 di MacheteBang/pollyanna su
GitHub.

**Ma iOS a volte la costruisce da sé.** Sull'iPad di Jomar, con
«Personalizza → Scuro», la vecchia icona del germoglio (verde su crema,
un'installazione rimasta in cache dalla 30g) diventava scura: iOS toglieva il
fondo e teneva il segno. Sull'iPhone, l'ensō reinstallato restava chiaro.

**La prova.** Ipotesi: iOS scartava la versione scura dell'ensō perché un segno
nell'inchiostro (`#33373d`) su fondo scuro sarebbe illeggibile; il germoglio
era in `#6f8a63`, un tono medio. Un commit di prova, su un'anteprima di Vercel
installata accanto alla produzione, ha messo l'ensō nello stesso verde, sullo
stesso crema. Sull'iPhone è rimasto chiaro: il colore del segno non c'entra.
Escluso il colore del segno; se contino la forma (germoglio contro ensō) o il
dispositivo (iPad contro iPhone) non si è indagato, perché in nessuno dei due
casi c'era un modo affidabile di ottenere lo scuro sull'iPhone.

**La scelta di Jomar: un'icona sola, sumi** (v2, D20). L'ensō nell'inchiostro
chiaro del tema scuro (`#ece6da`) su sumi pieno (`#1b1a18`), gli stessi colori
dello splash scuro. Jomar tiene la Home in modalità scura sull'iPhone e
sull'iPad; su una Home chiara è una delle tante icone scure. Scartato: la
carta della 30g.

Lo splash non cambia: ha già una versione per tema e non disegna il riquadro
dell'icona. Il manifest nemmeno: `background_color` e `theme_color` seguono il
tema della sessione, non l'icona. Su Android lo splash è quel colore con
l'icona al centro, quindi in chiaro un riquadro sumi su fondo carta: accettato,
come prima lo era il riquadro carta su fondo sumi.

### Un incidente di git, da non ripetere

Per annullare la prova era stato lanciato `git revert --no-edit HEAD -q`
seguito da un `git commit --amend` per il messaggio. `-q` non è un'opzione di
`git revert`, che si è fermato con un errore senza fare niente, e l'`--amend`
ha rinominato il commit di prova, già pubblicato, invece di annullarlo.
Riallineato con `git reset --soft` sul ramo remoto, senza forzare il push: la
prova resta nella storia del branch, e il commit successivo la sostituisce.
