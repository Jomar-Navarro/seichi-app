import { fill } from "@/lib/i18n/format";
import type { Dictionary } from "@/lib/i18n/dictionaries/it";

/**
 * L'avanzamento dell'onboarding (30g, scheda §3): tre segmenti da 4 di altezza e
 * 24 di larghezza — quelli fatti e quello attuale nell'inchiostro principale,
 * gli altri nel tono spento delle barre — e accanto, in didascalia, «1 di 3».
 *
 * Oggi solo il passo attuale era pieno, ed era verde: non si vedeva quanti ne
 * erano passati, e il verde dice «entrata» (v2 §6).
 *
 * Prende il dizionario come prop e non lo legge: serve a pagine server e client.
 */
export default function OnboardingProgress({
	step,
	t,
	className = "",
}: {
	step: 1 | 2 | 3;
	t: Dictionary["onboarding"];
	className?: string;
}) {
	return (
		<div className={`flex items-center gap-3 ${className}`}>
			<div
				role="progressbar"
				aria-label={t.progressLabel}
				aria-valuemin={1}
				aria-valuemax={3}
				aria-valuenow={step}
				className="flex gap-1.5"
			>
				{[1, 2, 3].map((i) => (
					<span key={i} className={`w-6 h-1 rounded-full ${i <= step ? "bg-cta" : "bg-track"}`} />
				))}
			</div>
			<span className="text-caption text-muted">{fill(t.progress, { step })}</span>
		</div>
	);
}
