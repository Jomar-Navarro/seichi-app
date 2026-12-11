/**
 * Il progresso della v2 (D10): una barra orizzontale sottile, alta 4,
 * nell'accento del tipo, per obiettivi e budget.
 *
 * Sopra il traguardo la barra resta piena, e lo dice il testo accanto, non un
 * colore più acceso: un colore in più inventerebbe un significato.
 *
 * La barra è un disegno: il numero lo scrive il chiamante accanto («46% dei
 * traguardi»). Per questo è nascosta agli screen reader salvo che arrivi un
 * `label`, e allora è un `progressbar` con il suo valore.
 */

/**
 * `kiri` è il neutro: un budget a riposo (30c), che non dice ancora niente.
 * Gli altri sono gli accenti dei tipi.
 */
export type ProgressTone = "midori" | "aka" | "ao" | "kin" | "murasaki" | "kiri";

// Classi per intero: lo scanner di Tailwind legge il testo, non il codice.
const FILL: Record<ProgressTone, string> = {
	midori: "bg-midori",
	aka: "bg-aka",
	ao: "bg-ao",
	kin: "bg-kin",
	murasaki: "bg-murasaki",
	kiri: "bg-kiri",
};

interface ProgressBarProps {
	/** Fra 0 e 1; oltre 1 la barra resta piena. */
	value: number;
	tone: ProgressTone;
	/** Il nome accessibile, se il numero non è già scritto accanto. */
	label?: string;
	className?: string;
}

export default function ProgressBar({ value, tone, label, className = "" }: ProgressBarProps) {
	const ratio = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
	const percent = Math.round(ratio * 100);

	return (
		<div
			className={`h-1 rounded-full bg-track overflow-hidden ${className}`}
			{...(label
				? { role: "progressbar", "aria-label": label, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": percent }
				: { "aria-hidden": true })}
		>
			<div
				className={`h-full rounded-full ${FILL[tone]} transition-[translate] duration-500 motion-reduce:transition-none`}
				// Larga quanto la barra e spostata indietro di ciò che manca: si muove
				// senza far ricalcolare la pagina, come farebbe una larghezza (#279). È
				// un dato, non una classe: uno `style` è l'unico modo.
				style={{ translate: `${(ratio - 1) * 100}%` }}
			/>
		</div>
	);
}
