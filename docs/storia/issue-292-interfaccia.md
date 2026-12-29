# #292, il quarto pezzo — l'interfaccia del cambio account

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva

Il portachiavi c'era (`issue-292-portachiavi`), la scheda rimasta indietro pure (`issue-292-scheda-indietro`), e nessuna
schermata li usava. Jomar ha approvato un prototipo da toccare il 2026-12-29, e il codice lo segue.

### Cosa è stato deciso, e perché

- **Chi ha un account solo non vede niente di nuovo**, tranne «Aggiungi un account» in Impostazioni. Il menu del nome
  resta quello di prima: una riga in più per tutti, per un gesto che fanno in pochi, non si paga.
- **Nel menu ci sono gli altri account, non quello in uso**: è già scritto sul comando che lo apre.
- **Il tetto di cinque tiene corto il menu.** Jomar ha chiesto cosa succede con molti account: le righe sono al più
  quattro, e su uno schermo basso scorrono da sole con l'ultima a metà, così i comandi sotto restano a vista.
- **«Esci» con più account chiede da quale.** Uscire da tutti senza dirlo farebbe riscrivere quattro password; uscire da
  uno solo senza dirlo lascerebbe aperti gli altri a chi credeva di aver chiuso.
- **Anche su `/start`**, che il prototipo non mostrava. Chi aggiunge un account mai configurato finisce lì, e la sua
  unica uscita chiudeva tutti gli account del dispositivo senza avvisare.
- **Il cambio è una route e non una server action**, come l'uscita. Un'action che scrive cookie fa ridisegnare a Next la
  pagina com'è: per un istante quella di Sara si riempie dei dati di Bruno, e la guardia della scheda indietro la ricarica
  sotto. E senza rete Next la terrebbe in coda.
- **Nome e foto stanno nel portachiavi.** Per leggerli dal database servirebbe la sessione di ogni account a ogni pagina.
  Della foto si tiene il solo percorso: l'indirizzo intero è il doppio, in un cookie che viaggia a ogni richiesta.

### Trappole

- ⚠️ **`AccountSheet` è il foglio di un conto.** Il primo giro l'ha sovrascritto con quello d'accesso, e se n'è accorto
  `tsc`. In inglese «account» è tutte e due le cose: i file di questo pezzo si chiamano `DeviceAccount…` e `SignInSheet`.
- **«DC Passa a Dario»**: le iniziali di `Avatar` sono testo, e finivano nel nome letto dallo screen reader. L'ha trovato
  uno scenario che cercava la riga dall'inizio del nome.
- **La riga toccata non si spegne** (`aria-disabled`): spenta perderebbe il fuoco, e all'errore chi usa la tastiera
  ricomincerebbe dall'alto.
- **Tolto l'ultimo account il gruppo sparisce con la conferma dentro.** Lo stato sta in chi mostra il gruppo «Account», e
  il fuoco va ad «Aggiungi un account», l'unico comando che c'è prima e dopo.
- **Una chiave che non c'è più** (tolta da un'altra scheda, o scaduta al tentativo di prima) apre il foglio come una
  scaduta: la frase «questo account non è su questo dispositivo» non diceva cosa fare.

- ⚠️ **Ciò che è in corso non si annulla, quindi non si chiude.** Chiuso il foglio con l'accesso in volo, la pagina
  passava all'altro account un attimo dopo, con ciò che si era cominciato a scrivere. Foglio e domande restano finché non
  c'è l'esito. L'hanno trovato le due letture indipendenti, con gli scenari tutti verdi. E la correzione ne aveva uno
  suo: Indietro consumava la voce del pannello che restava, e il secondo Indietro lasciava la pagina. Ora chi non si
  chiude lo dice (`false`), e `useCloseOnBack` gli ridà la voce.
- ⚠️ **Cambio e uscita riscrivono gli stessi cookie**, e sul computer la barra e Impostazioni sono a vista insieme: vinceva
  chi rispondeva per ultimo. Il menu del telefono spegneva «Esci» durante il cambio, gli altri due punti no.
- **La sessione scaduta toglie la chiave dal cookie, non dall'elenco a schermo**: «Esci» prometteva di passare a un account
  che non c'era più. L'elenco si aggiorna alla chiusura del foglio, e non prima: nella barra laterale, se era l'ultimo
  account, se ne andrebbe la tendina col foglio dentro.
- **Uscendo si prova il prossimo per sei secondi al più.** Oltre, la risposta parte senza di lui, e un rinnovo ancora in
  volo non arriva nel cookie: la chiave resta quella di prima, già usata. Supabase accetta di nuovo il token appena
  sostituito proprio per le risposte perse (lo dice la sua documentazione, qui non è provato); se no si rientra dal foglio.
- **Chi entra con Google o Facebook non ha una password da scrivere.** Scaduta la sessione, il foglio lo dice invece di
  rispondere «password sbagliata» a ogni tentativo. Aggiungerli da qui è un pezzo a parte.
- **«Passi a …» può non avverarsi**: se la sessione del prossimo l'ha chiusa un altro dispositivo si va a quello dopo, o
  fuori. Saperlo prima vorrebbe una richiesta per account a ogni «Esci».

### Come si prova

- `lib/cambio-account.test.ts` e `lib/portachiavi.test.ts`: i token, l'etichetta, e quattro chiavi lunghe quanto possono
  dentro un cookie.
- `tests/e2e/cambio-account.spec.ts`: due, tre e cinque account veri nello stesso browser.
