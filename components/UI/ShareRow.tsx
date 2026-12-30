import Link from "next/link";
import type { ReactNode } from "react";
import ProgressBar, { type ProgressTone } from "./ProgressBar";
import { departFrom, sourceMark } from "./journey-motion";
import type { JourneyPreview } from "@/lib/journey";

/**
 * La riga con la sua parte della v2 (D23, §8): la riga di una lista con la
 * barra sotto il nome e una didascalia sotto la barra. È la stessa per
 * «Risparmi» in home e per un obiettivo: cambiano l'accento e le parole.
 *
 * Sulla prima linea il nome e l'importo, neutro; la barra dice la parte; nella
 * didascalia la percentuale a sinistra e, se c'è, un altro fatto a destra (la
 * scadenza). Si accorcia il nome, mai l'importo.
 *
 * Non è una `ListRow`: quella dice un movimento, con il segno e l'inchiostro
 * del tipo sull'importo, e non ha una parte di niente.
 *
 * Va dentro uno `StoneGroup`, che mette i divisori.
 */

// Classi per intero: lo scanner di Tailwind legge il testo, non il codice.
const ICON_CLASS: Record<ProgressTone, string> = {
	midori: "text-midori",
	aka: "text-aka",
	ao: "text-ao",
	kin: "text-kin",
	murasaki: "text-murasaki",
	kiri: "text-muted",
};

interface ShareRowProps {
	/** Lucide a 22, tratto 1,5, senza pastiglia (D13): il colore lo mette la riga. */
	icon?: ReactNode;
	tone: ProgressTone;
	title: string;
	/** Già formattato. Un nodo perché in home l'occhio lo copre (`HideableAmount`). */
	amount: ReactNode;
	/** La parte, fra 0 e 1; `null` se non c'è un totale di cui esserlo: niente barra. */
	share?: number | null;
	/** Dove sta il limite sulla stessa scala di `share`, fra 0 e 1: una tacca (#312). */
	mark?: number | null;
	/** La didascalia: a sinistra la percentuale, a destra un altro fatto, anche nel suo inchiostro. */
	caption?: string;
	captionEnd?: ReactNode;
	/** Un fatto in più, sotto la didascalia. */
	captionBelow?: string;
	href?: string;
	/** La riga della pagina aperta accanto (D21), come in `ListRow`. Solo con `href`. */
	current?: boolean;
	/**
	 * L'obiettivo di cui è la riga (29d, #282), come in `ListRow`: il tocco dà
	 * nome e cifra allo scheletro, e loro fanno il viaggio. Solo con `href`.
	 */
	journey?: JourneyPreview;
	/** Per una riga che si apre in un pannello (il limite di una categoria, #312), al posto di `href`. */
	onClick?: () => void;
}

export default function ShareRow({ icon, tone, title, amount, share = null, mark = null, caption, captionEnd, captionBelow, href, current = false, journey, onClick }: ShareRowProps) {
	const content = (
		<>
			{icon && (
				<span aria-hidden className={`shrink-0 flex ${ICON_CLASS[tone]}`}>
					{icon}
				</span>
			)}
			<span className="flex-1 min-w-0 flex flex-col gap-1.5">
				<span className="flex items-baseline justify-between gap-2 text-body font-medium">
					<span {...sourceMark("name", journey?.id)} className="truncate">
						{title}
					</span>
					<span {...sourceMark("amount", journey?.id)} className="shrink-0 tabular-nums whitespace-nowrap">
						{amount}
					</span>
				</span>
				{share !== null && (
					<span className="relative block">
						<ProgressBar value={share} tone={tone} />
						{mark !== null && (
							// Trattenuta dentro la barra: a fondo scala uscirebbe a destra.
							<span aria-hidden className="absolute -top-1 w-0.5 h-3 rounded-full bg-foreground" style={{ left: `min(${mark * 100}%, 100% - 2px)` }} />
						)}
					</span>
				)}
				{(caption || captionEnd) && (
					<span className="flex items-baseline justify-between gap-3 text-caption text-muted tabular-nums">
						<span>{caption}</span>
						{captionEnd && <span className="text-right">{captionEnd}</span>}
					</span>
				)}
				{captionBelow && <span className="-mt-1.5 text-caption text-muted tabular-nums">{captionBelow}</span>}
			</span>
		</>
	);

	const classes =
		"flex items-center gap-3.5 px-5 py-4 text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground";

	if (onClick) {
		return (
			<button type="button" onClick={onClick} className={`${classes} w-full text-left cursor-pointer hover:bg-selected active:bg-selected`}>
				{content}
			</button>
		);
	}
	if (!href) return <div className={classes}>{content}</div>;
	return (
		<Link
			href={href}
			aria-current={current ? "page" : undefined}
			onClick={journey ? (event) => departFrom(event, journey) : undefined}
			className={`${classes} ${current ? "bg-selected" : "hover:bg-selected active:bg-selected"}`}
		>
			{content}
		</Link>
	);
}
