# #357 — Agenti nei worktree: il perimetro e la verifica guardano dove l'agente scrive

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

Il 2026-12-25 Jomar ha chiesto di lavorare in parallelo a quattro issue (#341, #295, #292
e #146) con il metodo dell'orchestratore: un agente per pezzo, ognuno nel suo worktree. I
hook degli agenti erano nati nella 29d (#282) e non erano mai stati provati dal vivo. Prima
di affidare lavoro vero c'è stata una prova, l'«ondata 0», in un worktree usa e getta.

### Cosa ha mostrato la prova

Un agente `esecutore`, lanciato dalla sessione principale, scriveva con percorsi assoluti
in `.claude/worktrees/prova-hook/`. Un registro temporaneo nei due hook ha annotato cosa
ricevevano:

- `CLAUDE_PROJECT_DIR` e `cwd` erano la cartella principale, anche per l'agente nel
  worktree;
- ogni chiamata portava `agent_id` e `agent_type`, e la verifica di fine lavoro
  (`SubagentStop`) riceveva anche `agent_transcript_path`.

Ne sono venute tre cose:

1. I hook erano attivi: la guardia ha fermato la scrittura fuori perimetro, la
   redirezione verso un file del progetto e `git add`.
2. La guardia leggeva il perimetro della radice, e un file del worktree diventava
   `.claude/worktrees/prova-hook/lib/…`. Due agenti in parallelo avrebbero diviso un
   perimetro solo.
3. La verifica è partita e ha guardato la radice. Nel worktree c'era un errore di tipo
   voluto, e l'agente ha chiuso senza essere rimandato indietro: il verde che non ha
   guardato (lezione 2).

### La correzione

- La guardia trova il worktree in cui cade il file (`worktreeRoot()`) e usa il suo
  `.claude/perimetro.txt`, con i percorsi relativi alla sua radice. Il perimetro stesso
  non si scrive mai: con un `**` nell'elenco l'agente avrebbe potuto allargarselo.
- La verifica legge nella trascrizione dell'agente gli Edit e i Write, ricava i worktree
  in cui ha scritto, e lancia lì `tsc` ed `eslint`. Se non ne ha toccato nessuno, guarda
  la radice come prima.
- La trascrizione, e non un elenco tenuto dall'orchestratore, perché l'`agent_id` si
  conosce solo a lancio avvenuto, e un elenco scritto a mano sarebbe una seconda fonte da
  tenere allineata (lezione 7).

### Come è stata provata

- Sei casi della guardia e la verifica, con gli input veri dell'ondata 0 e la trascrizione
  vera dell'agente, sulla versione nuova e su quella di master. La nuova lascia passare il
  perimetro del worktree e ferma il resto; master non sapeva leggere quel perimetro, e
  sulla stessa trascrizione lasciava chiudere senza controlli.
- Poi dal vivo, con lo stesso agente: la scrittura nel perimetro passa, quella fuori si
  ferma con il messaggio nuovo, e la verifica lo rimanda indietro una volta con `TS2322`,
  lasciandolo chiudere dopo la correzione.
- Una difesa provata e scartata: le virgolette, per `cmd.exe`, attorno ai percorsi con le
  parentesi (`app/(main)/…`). Senza, eslint trovava gli stessi errori veri: non servivano,
  e non sono entrate.

### Cosa resta fuori

- Il perimetro è del worktree, non dell'agente: chi scrivesse nel worktree di un altro
  sarebbe controllato col perimetro di quello. Ogni consegna dà a un agente un worktree
  solo.
- La trascrizione conta anche le scritture rifiutate: un tentativo in un altro worktree fa
  controllare anche quello. Più lento, non sbagliato.
- Il `tsc` della cartella principale non legge i worktree, perché TypeScript salta le
  cartelle che cominciano col punto. Escludere `.claude` in `tsconfig.json` non serve.
