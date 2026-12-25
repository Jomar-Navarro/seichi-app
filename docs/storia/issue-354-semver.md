# #354 — semver 7.8.6, l'avviso che Dependabot non chiudeva

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

Il 2026-12-21 GitHub ha aperto l'avviso Dependabot n. 11 (GHSA-rfgr-cjwv-66j6, moderato):
`semver` dalla 7.0.0 alla 7.8.5 impiega un tempo quadratico a leggere un *intervallo* di
versione costruito apposta. Solo blocco del processo, nessun dato esposto. Al 2026-12-25
nessuna PR di sicurezza era arrivata, e l'avviso si è visto solo come riga di `git push`.

### Perché in Seichi il rischio era nullo

`@serwist/turbopack` chiama `semver` solo in build, con `semver.gte(NEXT_VERSION, "16.0.0")`:
versione di Next e costante, entrambe nostre. Gli altri utenti sono ESLint e typescript-eslint.
Nessun testo dell'utente arriva a `semver`. Dependabot lo dice «runtime» solo perché
`@serwist/turbopack` sta in `dependencies`.

### Perché né `npm update` né Dependabot lo chiudevano

`@serwist/turbopack` 9.6.0, l'ultima stabile, dichiara `semver` alla versione **esatta**
`7.8.5`, non `^7`. Nessun aggiornamento può alzarla, e `npm update semver` non fa niente
senza dire perché. La correzione è la stessa di `zod` (#151): un override nel solo ramo di
Serwist, `overrides["@serwist/turbopack"].semver = "^7.8.6"`. Il lock cambia in due punti:
la copia principale passa alla 7.8.6, e sparisce quella che `sharp` teneva a parte.

### I difetti del giro

- **`npm dedupe` per sistemare un pacchetto rimescola l'albero**: ha alzato una decina di
  dipendenze indirette che non c'entravano, e lasciato `semver` dov'era. Annullato.
- **Il lock scritto con npm 11.6.2 perdeva i campi `libc`** che Dependabot scrive. npm
  11.21.3 rigenera il lock di `master` identico: i lock si scrivono con quella, o più nuova
  della stessa maggiore.
- **Prima di proporre «basta un update», leggi chi chiede il pacchetto e con che intervallo**
  (`dependencies.semver` di ogni voce del lock). Qui la diagnosi iniziale diceva «senza
  override», ed era falsa.
