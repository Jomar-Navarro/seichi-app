"use client";

import { useState, useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { useI18n } from "@/components/features/I18nProvider";
import TextAction from "@/components/UI/TextAction";
import { KEEP_ALIVE_ATTR } from "@/components/UI/useDialog";
import { getNewVersionCount, getServerNewVersionCount, subscribeNewVersion } from "@/lib/new-version";

/**
 * «È disponibile una nuova versione di Seichi», con «Ricarica» (#301): compare
 * quando un'action non è stata riconosciuta dal server (`lib/new-version.ts`).
 *
 * ⚠️ Non ricarica mai da sé: chi sta scrivendo un movimento perderebbe tutto
 * senza saperlo. Lo dice la seconda riga, e decide l'utente.
 *
 * Galleggia sopra i pannelli (`z-62`, sopra il loro 50) e sotto il velo del PIN
 * (65), perché il rifiuto arriva di solito salvando, a pannello aperto. Vive
 * dentro `<AppLockProvider>`: sotto il velo è inerte con tutto il resto. Non
 * ruba il fuoco.
 *
 * ⚠️ L'elemento esterno c'è sempre, anche vuoto: una regione viva nata insieme
 * al testo non viene letta. E porta `KEEP_ALIVE_ATTR`, o un pannello aperto lo
 * renderebbe `inert`: visibile, ma muto e intoccabile.
 */
export default function NewVersionNotice() {
	const { t } = useI18n();
	const count = useSyncExternalStore(subscribeNewVersion, getNewVersionCount, getServerNewVersionCount);
	// A quale rifiuto è stato chiuso: il successivo lo riporta.
	const [closedAt, setClosedAt] = useState(0);

	return (
		<div
			role="status"
			aria-live="polite"
			// ⚠️ L'avviso non è nella pila di `useDialog`: senza, Esc da qui chiudeva
			// il pannello sotto, con ciò che c'era scritto. `useDialog` rispetta
			// `defaultPrevented`.
			onKeyDown={(e) => {
				if (e.key !== "Escape") return;
				e.preventDefault();
				setClosedAt(count);
			}}
			className="fixed inset-x-4 top-[calc(env(safe-area-inset-top)+1rem)] z-62 lg:left-auto lg:w-96"
			{...{ [KEEP_ALIVE_ATTR]: "" }}
		>
			{count > closedAt && (
				<div className="surface-float-solid rounded-card flex items-start gap-2 py-3 ps-5 pe-2">
					<div className="min-w-0 flex-1 pt-1">
						<p className="text-note font-medium text-foreground">{t.pwa.updateAvailable}</p>
						<p className="text-note text-muted">{t.pwa.updateNeeded}</p>
						<TextAction onClick={() => window.location.reload()}>{t.pwa.updateReload}</TextAction>
					</div>
					<button
						type="button"
						onClick={() => setClosedAt(count)}
						aria-label={t.common.close}
						className="shrink-0 flex h-11 w-11 items-center justify-center rounded-full text-muted cursor-pointer active:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
					>
						<X size={16} strokeWidth={1.8} />
					</button>
				</div>
			)}
		</div>
	);
}
