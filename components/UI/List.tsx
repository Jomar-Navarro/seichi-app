import Link from "next/link";
import { Children, Fragment, isValidElement, type ReactNode, type Ref } from "react";
import { INK_SOURCE_ATTR, ROW_KEY_ATTR, ROW_NAME_ATTR } from "./ink-motion";
import { departFrom, sourceMark } from "./journey-motion";
import type { JourneyPreview } from "@/lib/journey";

/**
 * La lista della v2 (D3, D9, D13; §8): **un foglio solo**, cioè un gruppo di
 * pietra piatta con le righe divise da una linea sottile e raggruppate per
 * giorno sotto un titolo («Oggi», «Ieri», «22 novembre»). È la stessa lista in
 * home, in Movimenti e nel dettaglio di un conto; in home è solo più corta.
 *
 *   <ListSheet>
 *     <ListDay label="Oggi">
 *       <ListRow … />
 *       <ListRow … />
 *     </ListDay>
 *   </ListSheet>
 *
 * Le misure sono quelle del canvas della home: righe con 20 di margine e 12
 * sopra e sotto, icona a 22, 14 fra icona e testo; il divisore fra due righe
 * parte dal testo, quello fra due giorni va da bordo a bordo.
 */

export function ListSheet({
	children,
	className = "",
	containerRef,
}: {
	children: ReactNode;
	className?: string;
	/** Per `useInkDrop`: le posizioni delle righe si misurano da qui (29c, #281). */
	containerRef?: Ref<HTMLDivElement>;
}) {
	// `pb-1`: l'ultima riga ha 16 sotto e non 12, come nel canvas.
	return (
		<div ref={containerRef} className={`surface-stone rounded-card overflow-hidden pb-1 ${className}`}>
			{children}
		</div>
	);
}

/**
 * Un giorno della lista. Il titolo è una didascalia (12 a 500) in testo
 * secondario; dal secondo giorno in poi una linea piena lo separa dal giorno
 * prima. Il giorno non si ripete nelle righe: lo dice lui (D9).
 */
export function ListDay({ label, children, rowKey }: { label: string; children: ReactNode; rowKey?: string }) {
	return (
		<div className="[*+&]:shadow-[inset_0_1px_0_var(--line)]">
			{/*
				`rowKey` sta sul TITOLO e non sul giorno: la lista che fa posto (29c)
				sposta titoli e righe ognuno per sé, e un giorno che portasse con sé le
				sue righe le sposterebbe due volte.
			*/}
			<p {...{ [ROW_KEY_ATTR]: rowKey }} className="px-5 pt-4 pb-1 text-caption text-muted">
				{label}
			</p>
			<ListRows>{children}</ListRows>
		</div>
	);
}

/**
 * Le righe con la loro linea sottile in mezzo, senza un giorno sopra: dentro
 * `ListDay`, e da sole dove il giorno sta nella riga (i versamenti di un
 * obiettivo, 30h). La linea parte dal testo: dopo l'icona, o dal margine se le
 * righe non ne hanno una (`inset="text"`).
 */
export function ListRows({ children, inset = "icon" }: { children: ReactNode; inset?: "icon" | "text" }) {
	const rows = Children.toArray(children);

	return rows.map((row, i) => (
		<Fragment key={isValidElement(row) && row.key != null ? row.key : i}>
			{i > 0 && <div aria-hidden className={`h-px bg-line ${inset === "icon" ? "ml-14" : "ml-5"}`} />}
			{row}
		</Fragment>
	));
}

/**
 * Il tono di una riga: l'accento del tipo per l'icona e il suo inchiostro per
 * l'importo (accento ≠ inchiostro, `stili.md`). `neutral` è il trasferimento:
 * icona in testo secondario, importo nell'inchiostro principale, senza segno
 * e senza colore (v2 §5).
 *
 * Le classi sono scritte per intero: lo scanner di Tailwind legge il testo.
 */
export type RowTone = "midori" | "aka" | "ao" | "kin" | "murasaki" | "neutral";

const ICON_CLASS: Record<RowTone, string> = {
	midori: "text-midori",
	aka: "text-aka",
	ao: "text-ao",
	kin: "text-kin",
	murasaki: "text-murasaki",
	neutral: "text-muted",
};

const AMOUNT_CLASS: Record<RowTone, string> = {
	midori: "text-midori-ink",
	aka: "text-aka-ink",
	ao: "text-ao-ink",
	kin: "text-kin-ink",
	murasaki: "text-murasaki-ink",
	neutral: "text-foreground",
};

interface ListRowProps {
	/**
	 * L'icona della categoria: Lucide a 22, tratto 1,5, senza pastiglia (D13).
	 * Assente dove sarebbe la stessa per tutte: i versamenti di un obiettivo.
	 */
	icon?: ReactNode;
	tone: RowTone;
	/** La categoria; per un trasferimento «Origine → Destinazione». */
	title: string;
	/** Accanto al titolo: la graffetta di una ricevuta, con il suo nome accessibile. */
	titleMark?: ReactNode;
	/**
	 * La nota; senza nota il conto, se la lista mostra tutti i conti; altrimenti
	 * niente, e la riga ha una linea sola (D9). La scelta è del chiamante.
	 */
	subtitle?: string;
	/**
	 * Già formattato da `formatMoney()`, con il suo segno. Un nodo e non solo
	 * una stringa perché la home lo passa dentro `HideableAmount`, che l'occhio
	 * copre (Fase 30b).
	 */
	amount: ReactNode;
	/** Sotto l'importo, in testo secondario: l'importo d'origine di una spesa in viaggio (#305). */
	amountNote?: string;
	href?: string;
	onClick?: () => void;
	/**
	 * La riga della pagina aperta accanto alla lista (#261, Conti da 1280): il
	 * fondo della voce attiva, come `CommandRow`, e `aria-current`. Solo con
	 * `href`.
	 */
	current?: boolean;
	/**
	 * La chiave con cui la lista che fa posto ritrova la riga (`data-row-key`):
	 * l'id del movimento (29c, #281).
	 */
	rowKey?: string;
	/**
	 * Il conto di cui è la riga (29d, #282): il tocco ne dà nome e cifra allo
	 * scheletro del dettaglio, e il nome e la cifra della riga fanno il viaggio
	 * fino alla testata. Solo con `href`.
	 */
	journey?: JourneyPreview;
}

/*
 * Toccabile, la riga si scurisce appena al passaggio del mouse (30e, scheda di
 * Conti §6): `hover:` in Tailwind v4 vive dentro `@media (hover: hover)`, quindi
 * un tocco sul telefono non lo accende.
 */
export function ListRow({ icon, tone, title, titleMark, subtitle, amount, amountNote, href, onClick, current = false, rowKey, journey }: ListRowProps) {
	const content = (
		<>
			{icon && (
				<span aria-hidden {...{ [INK_SOURCE_ATTR]: "" }} className={`shrink-0 flex ${ICON_CLASS[tone]}`}>
					{icon}
				</span>
			)}
			<span className="flex-1 min-w-0 flex flex-col">
				<span className="flex items-center gap-1.5 min-w-0 text-body font-medium">
					<span {...{ [ROW_NAME_ATTR]: rowKey }} {...sourceMark("name", journey?.id)} className="truncate">
						{title}
					</span>
					{titleMark}
				</span>
				{subtitle && <span className="text-note text-muted truncate">{subtitle}</span>}
			</span>
			<span
				{...(icon ? {} : { [INK_SOURCE_ATTR]: "" })}
				{...sourceMark("amount", journey?.id)}
				className={`shrink-0 text-body font-medium tabular-nums whitespace-nowrap ${AMOUNT_CLASS[tone]} ${
					amountNote ? "flex flex-col items-end" : ""
				}`}
			>
				{amount}
				{amountNote && <span className="text-note font-normal text-muted">{amountNote}</span>}
			</span>
		</>
	);

	// `relative isolate`: la goccia d'inchiostro (29c) è uno strato `-1` dentro la
	// riga, che con `isolate` sta sopra il fondo della lista e sotto il testo.
	// Non cambia l'impilamento di nient'altro: la riga non ha z-index né figli
	// posizionati, hover e `active:` dipingono sul suo stesso fondo.
	const classes =
		"relative isolate flex items-center gap-3.5 w-full px-5 py-3 text-left text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground";

	if (href) {
		return (
			<Link
				href={href}
				{...{ [ROW_KEY_ATTR]: rowKey }}
				aria-current={current ? "page" : undefined}
				onClick={journey ? (event) => departFrom(event, journey) : undefined}
				className={`${classes} ${current ? "bg-selected" : "hover:bg-selected active:bg-selected"}`}
			>
				{content}
			</Link>
		);
	}
	if (onClick) {
		return (
			<button type="button" onClick={onClick} {...{ [ROW_KEY_ATTR]: rowKey }} className={`${classes} hover:bg-selected active:bg-selected cursor-pointer`}>
				{content}
			</button>
		);
	}
	return (
		<div {...{ [ROW_KEY_ATTR]: rowKey }} className={classes}>
			{content}
		</div>
	);
}
