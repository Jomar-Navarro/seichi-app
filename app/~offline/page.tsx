import AuthShell from "@/components/UI/AuthShell";
import AuthStatus from "@/components/UI/AuthStatus";
import Button from "@/components/UI/Button";
import { getI18n } from "@/lib/i18n/server";

/**
 * Fallback offline (Fase 25). Registrata in `app/sw.ts` come pagina servita
 * dal service worker quando una NAVIGAZIONE (non una fetch di dati) fallisce
 * per mancanza di rete — è la parte "onesta" della scelta lasciata aperta
 * dall'issue #68 ("una schermata onesta, o niente"), possibile ora che il
 * service worker esiste comunque per l'installabilità.
 *
 * ⚠️ Zero dati, deliberatamente: qui non arriva né un saldo né un totale,
 * niente che possa essere letto come "l'ultimo numero visto" — è la stessa
 * regola per cui questo service worker non mette in cache nessuna pagina
 * applicativa. Un numero vecchio spacciato per attuale è il difetto che
 * l'intera fase esiste per evitare.
 *
 * Dalla 30g prende l'ensō e il fondo con gli aloni delle pagine dove l'app si
 * presenta (scheda §9), senza il colore dell'errore: una frase e un comando.
 * Il segno è un SVG nell'HTML, quindi si precacha con la pagina.
 *
 * Server component: il comando è un <Link> di Next, che emette un <a> vero
 * anche prima di qualunque idratazione — «torna alla home» funziona anche se
 * il JS della pagina non dovesse mai caricarsi, che è precisamente lo
 * scenario peggiore per cui questa pagina esiste.
 */
export default async function OfflinePage() {
	const { t } = await getI18n();

	return (
		<AuthShell center>
			<AuthStatus title={t.pwa.offlineTitle} description={t.pwa.offlineDescription}>
				<Button variant="secondary" href="/" className="w-full">
					{t.pwa.offlineBack}
				</Button>
			</AuthStatus>
		</AuthShell>
	);
}
