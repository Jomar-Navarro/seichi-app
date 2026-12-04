"use client";

import { useI18n } from "@/components/features/I18nProvider";
import { currencySymbol } from "@/lib/i18n/format";
import { useUIStore } from "@/store/useUIStore";

/**
 * Un importo che l'occhio della home copre (Fase 30b): al posto delle cifre,
 * dei punti. Le cifre arrivano già formattate, così chi lo usa può restare un
 * server component e passare solo una stringa.
 *
 * - `mask="money"` (di default): «€ ••••», il simbolo resta e dice che lì c'è
 *   un importo;
 * - `mask="bare"`: «••••», per le cifre scritte senza simbolo (le parti del
 *   flusso);
 * - `mask="short"`: «••», sopra le barre di Analisi, dove lo spazio è di una
 *   colonna.
 *
 * Coperto, l'importo non lascia traccia nemmeno nel nome accessibile: chi
 * copre lo schermo lo fa anche per chi gli sta accanto con uno screen reader.
 */
export default function HideableAmount({
	value,
	mask = "money",
}: {
	value: string;
	mask?: "money" | "bare" | "short";
}) {
	const hidden = useUIStore((s) => s.amountsHidden);
	const { currency, locale } = useI18n();

	if (!hidden) return <>{value}</>;
	if (mask === "short") return <>••</>;
	if (mask === "bare") return <>••••</>;
	return <>{`${currencySymbol(currency, locale)} ••••`}</>;
}
