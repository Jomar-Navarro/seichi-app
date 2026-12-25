import AuthShell, { Spacer } from "@/components/UI/AuthShell";
import Announcer from "@/components/UI/Announcer";
import Enso from "@/components/UI/Enso";
import { SheetLayers } from "@/components/UI/SheetLayer";
import { OfflineActions, OfflineLead } from "@/components/features/OfflinePageParts";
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
 * presenta (scheda §9), senza il colore dell'errore. Il segno è un SVG
 * nell'HTML, quindi si precacha con la pagina. Dalla #309 è composta come il
 * benvenuto, con «Annota una spesa» in fondo, sotto il pollice.
 *
 * ⚠️ Il service worker la serve per QUALUNQUE indirizzo, di solito `/`: niente
 * qui dentro deve leggere l'indirizzo. «Torna alla home» è un `<a>` vero
 * nell'HTML, che funziona anche se il JavaScript non parte.
 *
 * ⚠️ Lo strato dei pannelli e la regione degli annunci stanno nel layout di
 * `(main)`, che qui non c'è: se li porta lei. I due fondi sono la pagina e ciò
 * che le resta dietro quando arretra sotto il pannello (`sheet-motion.ts`).
 */
export default async function OfflinePage() {
	const { t } = await getI18n();

	return (
		<div className="flex-1 flex flex-col" style={{ background: "var(--background-under)" }}>
			<div data-recede="page" className="flex-1 flex flex-col" style={{ background: "var(--background)" }}>
				<AuthShell center>
					<Spacer />
					<div className="flex flex-col items-center text-center">
						<Enso size={72} decorative />
						<h1 className="mt-6 text-title">{t.pwa.offlineTitle}</h1>
						<OfflineLead />
					</div>
					<Spacer />
					<OfflineActions />
				</AuthShell>
			</div>
			<SheetLayers />
			<Announcer />
		</div>
	);
}
