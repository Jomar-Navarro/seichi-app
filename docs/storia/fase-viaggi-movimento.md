# Viaggi, le tappe in movimento — #326

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

Il progetto e le misure sono in `docs/design/schede/viaggi-movimento.md`, dal prototipo approvato il
2026-12-23. Qui c'è ciò che si è deciso scrivendo il codice.

### Il mezzo

- **Si sceglie, non si indovina** dal testo: `arrival_mode`, sei valori, NULL = non detto. Per questo
  sono bottoni che si possono togliere (`aria-pressed`) e non un gruppo di radio.
- Il gruppo si chiama «Mezzo» per i lettori di schermo: «Come ci arrivi» è già il nome del campo
  sotto, e due cose con lo stesso nome non si distinguono.
- Su un telefono da 360 px il nome del mezzo scelto allarga la riga, che scorre.

### Le decisioni sul movimento

- **Si muovono gli elementi veri, senza copie.** `journey-motion.ts` ne fa due per ogni testo, perché
  la pagina d'arrivo non c'è ancora. Qui la pagina del viaggio conosce già tutte le tappe: le lascia
  nello store al tocco (`tripPreview`), e lo scheletro disegna subito l'elenco vero. Quando arriva la
  pagina, ne prende il posto e prosegue dallo stesso istante.
- **Nello scheletro le tappe si leggono e non si toccano.** Un pannello aperto lì sparirebbe con lo
  scheletro.
- **Annullare è portare a termine.** Sotto ogni animazione c'è già lo stato d'arrivo, quindi un tocco
  cancella tutto e la pagina è quella giusta. Vale anche per il cambio di città: il DOM dice
  «oggi Kyoto» dal primo istante, e solo il pieno del numero aspetta.
- **Il ritorno si muove solo con Indietro del sistema.** Con la freccia la pagina del viaggio passa dal
  suo scheletro: un numero che vola verso una pagina che non c'è resterebbe sospeso. E mai col gesto
  dal bordo di iOS, che anima già da sé.
- **Il cambio di città aspetta di essere visto.** Se i due numeri sono fuori schermo comincia quando ci
  arrivano; dietro il blocco o in una scheda nascosta non parte. Il ricordo si scrive quando il mezzo
  si stacca, quindi chi esce prima lo ritrova.
- **Chi non può ricordare non mostra**: senza `localStorage` partirebbe a ogni apertura.
- Il ricordo tiene solo gli id di oggi, e il giorno dopo ricomincia: non cresce.
- **Una tappa eliminata non muove niente**, come nelle altre liste (#164).

### Trovato collaudando

- **Sotto un foglio che scende la pagina è ancora rimpicciolita.** Misurate col rettangolo a schermo, le
  righe ferme si spostavano di qualche pixel e la goccia cadeva sopra il numero. Si misura nel
  layout (`layoutPlace()`), che le trasformazioni non toccano. **Il gemello era in produzione dalla
  29c**: in Movimenti, salvando, quattro righe che dovevano scendere di 67 px partivano da 60, 55, 50 e
  45. Ora `useInkDrop` misura con la stessa funzione.
- L'icona del mezzo era accesa durante tutto l'ingresso: il cambio di città, partito dopo, copriva la
  sua dissolvenza. Fra due animazioni sulla stessa proprietà vince l'ultima creata, quindi il cambio
  si prepara per primo.
- Un elemento con una trasformazione in corso diventa l'`offsetParent` dei suoi figli: la posizione si
  somma risalendo fino alla lista.

### Collaudo

- `lib/stops-motion.test.ts`: che cosa è cambiato fra due elenchi, quando si cambia città, il ricordo, la
  rotta del mezzo.
- `supabase/tests/tappe.test.sql`: i sei mezzi, il NULL, un valore fuori elenco.
- `tests/e2e/viaggi-tappe-movimento.spec.ts`: un registratore avvolge `Element.animate` e dice che pezzo si
  muove, da dove e se c'era ancora un pannello. Le controprove sono in testa al file.
- I fotogrammi si guardano fermando ogni animazione a un istante scelto (`currentTime`): treno, aereo,
  senza mezzo, tappa nuova, scambio, tema scuro.
