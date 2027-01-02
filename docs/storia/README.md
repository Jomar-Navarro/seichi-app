# La storia di Seichi, per area

Prima di cambiare un'area, leggi i suoi file: decisioni prese con Jomar, alternative
scartate, difetti trovati e come sono stati collaudati. Le regole che ne discendono
stanno in `CLAUDE.md` e in `.claude/rules/`.

I commenti del codice e delle migration citano ancora «CLAUDE.md, Fase N» o «sezione Auth
Flow»: quei titoli sono rimasti identici in questi file, quindi li trovi con
`grep -rn "<titolo>" docs/storia`.

Un file nuovo si chiama `fase-NN-…md` o `issue-NNN-…md`, comincia con le stesse righe
d'intestazione degli altri, e ha la sua riga qui sotto.

| area | file |
|---|---|
| database, migration, schema | `schema-annotato`, `issue-043-ricostruzione-schema`, `issue-123-database-integrita`, `issue-154-anon`, `issue-157-supabase-cli`, `issue-158-categorie-proprietario` |
| job notturno, ricorrenti, notifiche | `issue-047-job-giornaliero`, `fase-17-budget-notifiche`, `issue-117-ricorrenti-obiettivi`, `issue-173-ricorrenti-esito`, `issue-160-osservabilita` |
| budget e disponibile | `fase-17-budget-notifiche`, `fase-24a-disponibile` |
| Pianifica, il piano di un mese | `issue-146-pianifica` |
| conti, saldi, trasferimenti, conto ricordato | `fase-20a-conti`, `fase-20b-trasferimenti`, `issue-112-conto-guardato`, `issue-217-conto-durante-scheletro`, `issue-062-conti-swipe`, `issue-175-collaudi-conti`, `fase-30e-conti` |
| obiettivi | `fase-30h-obiettivi`, `issue-117-ricorrenti-obiettivi`, `issue-121-numeri` |
| movimenti: lista, form, importi | `issue-009-lista-movimenti`, `issue-148-movimenti`, `issue-150-form-tre-stati`, `issue-122-form-movimento`, `issue-119-importi`, `issue-220-note-lunghe`, `issue-222-ricorrenza-dal-movimento`, `issue-351-annotare-ovunque` (un movimento da un'annotazione), `issue-366-risposta-persa` (la stessa richiesta due volte, qui e in ogni pannello che crea), `fase-30c-movimenti`, `fase-30d-pannello`, `issue-164-annulla-eliminazione` (eliminare con «Annulla») |
| home, /analisi, report: i numeri | `fase-20a-conti`, `issue-121-numeri`, `fase-23-export-report`, `fase-30b-home`, `fase-30j-analisi`, `issue-168-calendario-spese` (quando si spende, e le categorie a confronto) |
| import ed export | `fase-21-import`, `issue-118-import`, `issue-102-import-per-tipologia` (un gruppo per tipologia, il conteggio che porta alla card), `fase-23-export-report`, `issue-162-archivio` |
| icone di categorie e obiettivi | `issue-147-icone-libreria` |
| investimenti | `fase-30i-investimenti`, `fase-21b-disinvestimento`, `issue-061-investimenti-tipologie`, `issue-102-import-per-tipologia` |
| ricevute, avatar, Storage | `fase-22-ricevute`, `issue-120-ricevute-orfane`, `fase-16-storage` |
| coach | `fase-24a-disponibile`, `fase-24b-coach`, `fase-24c-chat-progetto` |
| tema, stili, accessibilità | `zen-glass-origine` (la filosofia e il prompt originale), `fase-30a-fondamenta` (token e pezzi della v2), `fase-30b-home` (la home, le barre di navigazione), `issue-295-barra-laterale` (la barra del computer, un controllo solo per il tema), `fase-18-tema`, `issue-081-firefox-bordi`, `issue-126-contrasto`, `issue-153-movimento-ridotto`, `issue-165-dialog`, `issue-214-indietro`, `issue-328-indietro-dopo-un-salvataggio`, `issue-389-scenari-a-caso` (un pannello chiuso subito dopo un salvataggio, un Indietro di troppo), `fase-30f-impostazioni` (Impostazioni) |
| lingua e valuta | `fase-19-lingua`, `issue-171-valuta`, `fase-30f-impostazioni` |
| accesso, onboarding, sessione | `auth-flusso`, `issue-294-onboarding-a-meta`, `issue-341-esci` (l'uscita, una sola), `issue-292-esci-qui` (solo da questo dispositivo, e dagli altri), `issue-292-portachiavi` (più account sullo stesso dispositivo), `issue-292-scheda-indietro` (una scheda rimasta sull'account di prima), `issue-292-interfaccia` (passare da uno all'altro, e «Da quale account esci?»), `costo-richieste-supabase`, `fase-30g-presentazione` (le pagine di accesso e l'onboarding sul modello) |
| errori e letture fallite | `issue-124-errori`, `issue-160-osservabilita`, `issue-301-versione-nuova`, `issue-341-esci` (i moduli dell'account quando l'action non risponde) |
| PWA, avvio, splash | `fase-25-pwa`, `issue-127-pwa-audit`, `fase-viaggi-senza-rete` (la pagina senza rete che annota), `issue-351-annotare-ovunque` (anche fuori dai viaggi, la riga in home), `splash-avvio`, `issue-233-sw-statico`, `issue-260-residui-telefono` (l'icona sumi), `issue-263-icone` (favicon e link delle icone) |
| blocco app | `fase-26a-pin`, `fase-26b-biometrico`, `issue-125-pin`, `fase-30g-presentazione` (lo sblocco sul modello) |
| movimento, animazioni | `fase-29a-risposta-al-tocco`, `fase-29b-il-foglio` (i pannelli), `fase-29c-il-movimento-nuovo` (importo, Salva, goccia, cifre), `fase-29d-dalla-riga-al-dettaglio` (il viaggio, gli scheletri del dettaglio), `fase-29e-le-tendine-e-analisi` (le tendine, le colonne, il fondo dei chip), `fase-29f-i-momenti-rari` (l'ensō dell'obiettivo, lo sblocco, il tema), `issue-153-movimento-ridotto` |
| viaggi: spese di gruppo, conto collegato | `fase-viaggi-nucleo`, `fase-viaggi-contanti`, `fase-viaggi-valute` (uno scalo, più valute estere), `issue-344-valuta-per-paese` (la valuta trovata dal paese), `fase-viaggi-cambio-di-oggi` (gli euro della prima spesa, cosa esce verso il servizio), `fase-viaggi-riepilogo` (il messaggio per il gruppo, condividere e copiare), `fase-viaggi-senza-rete` (annotare senza rete, cosa resta sul telefono), `fase-viaggi-budget` (la pagina rifatta, promemoria), `fase-viaggi-al-giorno` (quanto al giorno, nella valuta del posto), `fase-viaggi-regali` (andata e ritorno, a chi si fanno), `issue-394-promemoria-avvisi` (quando avvisano, e all'ora di dove), `fase-viaggi-tappe`, `fase-viaggi-voli` (voli e scali, dove si è adesso, i voli sulla mappa), `fase-viaggi-ordine` (riordinare trascinando), `fase-viaggi-posti` (cosa vedere in una tappa, giorno per giorno), `fase-viaggi-posti-mappa` (dove sta un posto, la ricerca con Nominatim e le sue condizioni), `fase-viaggi-movimento` (il mezzo, le tappe che si muovono), `fase-viaggi-mappa` (la mappa, la ricerca dei posti, cosa esce verso i servizi), `fase-viaggi-mappa-3d` (globo, rilievo, treno e aereo di carta), `fase-viaggi-mappa-giro` («Mostra tutte» in 3D, una tratta alla volta; le foto del satellite) |
| telefono, tablet, desktop | `fase-27-mobile`, `fase-28-responsive`, `fase-28e-desktop`, `issue-260-residui-telefono` (la barra in basso), `issue-261-computer` (le pagine sugli schermi larghi, lo zoom), `issue-172-scorciatoie`, `issue-295-barra-laterale` |
| prestazioni, regione | `costo-richieste-supabase` |
| dipendenze, CI, test | `issue-151-dipendenze`, `issue-152-ci`, `issue-155-test-unitari`, `issue-156-e2e`, `issue-332-ci-divisa` (gli scenari in parti, `e2e` che li riassume), `issue-354-semver` (un avviso su una versione esatta, l'override) |
| agenti, hook, worktree | `fase-29d-dalla-riga-al-dettaglio` (i hook: perimetro, sola lettura, verifica), `issue-357-agenti-nei-worktree` (un perimetro per worktree, la verifica dove l'agente scrive) |
| limiti di frequenza | `issue-161-limiti` |
| gli avvisi sul telefono | `issue-167-notifiche-telefono`, `issue-394-promemoria-avvisi` (i promemoria di un viaggio) |
| primi passi, la card in home | `issue-163-primi-passi`, `issue-294-onboarding-a-meta` (l'invito) |
| documentazione, README, memoria del progetto | `issue-159-documentazione` |
| l'ordine delle fasi com'era | `ordine-delle-fasi` |
