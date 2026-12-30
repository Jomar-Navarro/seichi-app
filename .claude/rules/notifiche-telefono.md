---
paths:
  - "app/sw.ts"
  - "app/api/cron/avvisi/**"
  - "app/(main)/impostazioni/notifiche/**"
  - "components/features/Push*.tsx"
  - "lib/push-*.ts"
  - "lib/web-push*.ts"
  - "scripts/push-keys.mjs"
  - "supabase/migrations/*push*.sql"
  - "supabase/tests/avvisi-telefono.test.sql"
  - "tests/e2e/notifiche.spec.ts"
---

# Avvisi sul telefono

Storia: `docs/storia/issue-167-notifiche-telefono`. La campanella è un'altra cosa: `database.md`.

1. **Che cosa è dovuto lo decide il database (`send_due_pushes()`), la frase e la cifratura sono
   dell'app (`/api/cron/avvisi`).** Un avviso nuovo è un `insert` in `push_deliveries`, un `kind` nel
   suo vincolo e un ramo in `pushMessage()`. Perché: Postgres non sa firmare un push né la lingua.
2. ⚠️ **La route non legge il database**: la richiesta porta tutto. Perché: per leggere le righe di un
   utente servirebbe la chiave segreta di Supabase, che non va su Vercel.
3. ⚠️ **Mai un importo in un avviso.** Perché: lo schermo bloccato lo legge chiunque.
4. ⚠️ **Un'iscrizione è morta solo su `{"result":"gone"}`, mai su un codice HTTP.** Perché: una route
   che manca risponde 404, e spegnerebbe gli avvisi a tutti. Si segna (`gone_at`) e non si toglie: il
   browser la ridarebbe uguale. Ne chiede una nuova `connectDevice()`, l'unico modo di collegarsi.
5. **Ogni avviso ha `expires_at`**, l'istante in cui la frase diventa falsa o arriverebbe di notte.
   Vale per i tentativi e per il servizio del telefono (`ttl`).
6. **L'ora è quella del dispositivo** (`push_subscriptions.time_zone`), e il doppione lo ferma
   `dedup_key` per dispositivo, non per iscrizione. Perché: in viaggio il fuso cambia, e chi spegne e
   riaccende riceverebbe da capo l'avviso del mattino.
7. **L'iscrizione finisce con la sessione che l'ha accesa**: il giro la toglie, e `PushSync` la rifà
   quando si rientra. Perché: chi esce da un dispositivo, anche da lontano, non deve più riceverne; e
   una sessione che scade da sé li spegnerebbe senza dirlo.
8. **L'iscrizione del browser è di tutti gli account del dispositivo** (#292): spegnere toglie la riga
   di uno, `unsubscribe()` li spegne tutti. Si usa solo in `connectDevice()`, su un'iscrizione morta.
9. ⚠️ **L'indirizzo arriva dal client e il server ci fa una POST**: solo i servizi dei browser, in
   `isPushEndpoint()` e nel vincolo della tabella, che vanno insieme.
10. **Il permesso si chiede solo toccando l'interruttore**, e `requestPermission()` è la prima cosa dopo
    il tocco. Perché: un rifiuto si toglie solo dalle impostazioni del telefono, e Safari accetta la
    domanda solo dentro il gesto.
11. **Il worker mostra sempre qualcosa**, anche su un messaggio illeggibile. Perché: dopo qualche push
    silenzioso Safari toglie il permesso.
12. **I tocchi su quella pagina si fanno in fila** (`run()` in `PushSettings`). Perché: un tocco dato
    mentre il primo si salvava andava perso in silenzio.
13. ⚠️ **Le chiavi VAPID non si cambiano.** Perché: ogni iscrizione è legata alla sua, e si
    riaccenderebbe a mano su ogni telefono. Il segreto della route sta in due posti, Vercel
    (`PUSH_SECRET`) e Vault (`push_secret`): si cambiano insieme.
14. **Un guasto lo dice il job della notte** (`push_problem()`, passo `push`), con l'email delle 06:00.
    Perché: un cron morto non può annunciarsi. Nell'app non si dice (`ShownJobHealth`): basta un
    dispositivo che non li riceve, e il verdetto è uno per tutti.
15. **Un test non chiama mai un servizio vero.** La consegna vera si prova in un Chrome con finestra
    contro il database locale, poi sul telefono.
