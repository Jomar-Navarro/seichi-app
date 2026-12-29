import Link from "next/link";
import { ArrowUpRight, ChevronDown, ChevronRight } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";

/**
 * La riga di un elenco di comandi della v2 (§8): Impostazioni, menu.
 *
 * L'icona a 22, al tratto, in testo secondario; il titolo da 16 a 500; il
 * valore in testo secondario a destra; in fondo il segno della D17, che dice
 * cosa succede prima del tocco:
 *
 * - `"page"`: «›», apre una pagina (di norma con `href`);
 * - `"menu"`: «⌄», apre una tendina sul posto;
 * - `"external"`: «↗», porta fuori da Seichi, in un'altra app o scheda (#319);
 * - `"none"`: niente, il comando si usa lì (un campo, dei chip, «Esci»).
 *
 * Il segno non si sceglie a gusto: segue ciò che la riga fa. Per questo è
 * obbligatorio, e non dedotto da `href`, che non distingue una tendina da un
 * comando immediato.
 *
 * Va dentro uno `StoneGroup`, che mette i divisori. Alta almeno 56.
 */

export type CommandTrailing = "page" | "menu" | "external" | "none";

interface CommonProps {
	/** Lucide a 22, tratto 1,5: il colore lo mette la riga. */
	icon?: ReactNode;
	label: string;
	/** Una seconda riga sotto il titolo, in testo secondario. */
	subtitle?: string;
	/** Il valore attuale, a destra: «Italiano», «Attivo», un conteggio. */
	value?: ReactNode;
	trailing: CommandTrailing;
	/**
	 * `danger` solo per ciò che perde dati e non si annulla (v2 §6): eliminare
	 * l'account, un conto, un import. Colora il titolo nell'inchiostro aka.
	 * Uscire non è pericoloso.
	 */
	tone?: "default" | "danger";
	/** Spenta: si vede, non si usa, e lo screen reader lo dice. */
	disabled?: boolean;
	/** Per una riga che apre una tendina: `aria-haspopup` e `aria-expanded`. */
	expanded?: boolean;
	/**
	 * La pagina che la riga apre è quella aperta accanto (#261, D21): il fondo
	 * della voce attiva della barra laterale (v2 §10) e `aria-current`.
	 */
	current?: boolean;
	/** Il testo va a capo invece di troncarsi: la riga è il posto dove si legge (una tappa, #319). */
	wrap?: boolean;
}

/*
 * Una riga apre una pagina (`href`), fa qualcosa sul posto (`onClick`, o `submit` in
 * un `<form>`, che funziona anche prima dell'idratazione) o mostra soltanto (nessuno
 * dei tre): mai insieme, perché un `onClick` accanto a un `href` non partirebbe mai.
 */
type CommandRowProps = CommonProps &
	(
		| { href: string; onClick?: never; submit?: never }
		| { href?: never; onClick: (e: MouseEvent<HTMLButtonElement>) => void; submit?: never }
		| { href?: never; onClick?: never; submit?: boolean }
	);

export default function CommandRow({
	icon,
	label,
	subtitle,
	value,
	trailing,
	tone = "default",
	href,
	onClick,
	submit,
	disabled,
	expanded,
	current = false,
	wrap = false,
}: CommandRowProps) {
	const content = (
		<>
			{icon && (
				<span aria-hidden className="shrink-0 flex text-muted">
					{icon}
				</span>
			)}
			<span className="flex-1 min-w-0 flex flex-col text-left">
				<span className={`text-body font-medium ${wrap ? "whitespace-pre-line wrap-break-word" : "truncate"} ${tone === "danger" ? "text-aka-ink" : ""}`}>
					{label}
				</span>
				{subtitle && <span className={`text-note text-muted ${wrap ? "wrap-break-word" : "truncate"}`}>{subtitle}</span>}
			</span>
			{/* `!= null` e non `&&`: un conteggio a 0 resterebbe uno `0` nudo. */}
			{value != null && <span className="shrink-0 max-w-[60%] truncate text-body text-muted">{value}</span>}
			{trailing === "page" && <ChevronRight aria-hidden size={20} strokeWidth={1.5} className="shrink-0 text-muted" />}
			{trailing === "menu" && <ChevronDown aria-hidden size={20} strokeWidth={1.5} className="shrink-0 text-muted" />}
			{trailing === "external" && <ArrowUpRight aria-hidden size={20} strokeWidth={1.5} className="shrink-0 text-muted" />}
		</>
	);

	const classes = [
		"flex items-center gap-3.5 w-full min-h-14 px-5 py-3 text-foreground",
		"focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground",
		disabled ? "opacity-50" : "",
	].join(" ");

	if (href && !disabled && trailing === "external") {
		return (
			<a href={href} target="_blank" rel="noopener noreferrer" className={`${classes} hover:bg-selected active:bg-selected`}>
				{content}
			</a>
		);
	}
	if (href && !disabled) {
		return (
			<Link
				href={href}
				aria-current={current ? "page" : undefined}
				className={`${classes} ${current ? "bg-selected" : "hover:bg-selected active:bg-selected"}`}
			>
				{content}
			</Link>
		);
	}
	if (onClick || submit) {
		return (
			<button
				type={submit ? "submit" : "button"}
				// L'evento serve a una tendina, che si ancora alla riga (`currentTarget`).
				onClick={onClick}
				disabled={disabled}
				aria-haspopup={trailing === "menu" ? "listbox" : undefined}
				aria-expanded={trailing === "menu" ? expanded : undefined}
				className={`${classes} enabled:hover:bg-selected enabled:active:bg-selected enabled:cursor-pointer`}
			>
				{content}
			</button>
		);
	}
	// <span> e non <div>: una riga statica può stare anche dentro un <button>, che
	// accetta solo phrasing content. Una riga con `href` spenta arriva qui:
	// `aria-disabled` dice che c'è un comando e non si può usare.
	return (
		<span className={classes} aria-disabled={disabled || undefined}>
			{content}
		</span>
	);
}
