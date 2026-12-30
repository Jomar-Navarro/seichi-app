/**
 * Le chiavi degli avvisi sul telefono (#167), una volta sola: `node scripts/push-keys.mjs`.
 *
 * Stampa ciò che va su Vercel e ciò che va in Vault, il deposito dei segreti di Supabase. Non salva
 * niente: rilanciarlo dà chiavi nuove.
 *
 * ⚠️ Cambiare le chiavi VAPID spegne le notifiche su ogni telefono: vanno riaccese a mano. Cambiare
 * solo `PUSH_SECRET` no, purché sia lo stesso nei due posti.
 */
import { createECDH, randomBytes } from "node:crypto";

const pair = createECDH("prime256v1");
pair.generateKeys();
// Node toglie gli zeri in testa: la chiave è sempre di 32 byte.
const privateKey = Buffer.concat([Buffer.alloc(32), pair.getPrivateKey()]).subarray(-32);
const secret = randomBytes(32).toString("base64url");

console.log(`Su Vercel, Settings → Environment Variables (Production), prima del deploy:

NEXT_PUBLIC_VAPID_PUBLIC_KEY=${pair.getPublicKey("base64url")}
VAPID_PRIVATE_KEY=${privateKey.toString("base64url")}
PUSH_SECRET=${secret}

Su Supabase, SQL Editor, dopo la migration:

select vault.create_secret('https://seichi-app.vercel.app/api/cron/avvisi', 'push_url');
select vault.create_secret('${secret}', 'push_secret');
`);
