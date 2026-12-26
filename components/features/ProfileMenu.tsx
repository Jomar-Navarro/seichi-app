"use client";

import { useState, useRef, useEffect, useId, type ReactNode } from "react";
import Link from "next/link";
import { Settings, LogOut, ChevronDown } from "lucide-react";
import Avatar from "@/components/UI/Avatar";
import MenuSurface from "@/components/UI/MenuSurface";
import { useDismissLayer } from "@/components/UI/useDialog";
import ThemeToggle from "./ThemeToggle";
import { useI18n } from "./I18nProvider";
import { useSignOut } from "./useSignOut";

interface ProfileMenuProps {
	initials: string;
	/** Foto profilo, se caricata — altrimenti si mostrano le iniziali */
	avatarUrl?: string | null;
	/** Nome accanto all'avatar. */
	name: string;
	/**
	 * Riga sopra il nome — solo `header`: il saluto per ora del giorno
	 * (`HomeGreeting`), un componente perché l'ora è quella del browser.
	 */
	greeting?: ReactNode;
	/** Riga sotto il nome — solo `sidebar` ("3 conti attivi"). */
	subtitle?: string;
	/**
	 * Dove sta il menu, e quindi verso dove si apre.
	 *
	 * - `header` (default): il gruppo avatar+saluto+nome in cima alla home,
	 *   pannello che si apre SOTTO, ancorato a sinistra.
	 * - `sidebar` (issue #108): la card in fondo alla rail desktop, pannello
	 *   che si apre SOPRA — sotto non c'è spazio, è il fondo dello schermo.
	 *
	 * ⚠️ Una variante e non un secondo menu: tema ed esci sono condivisi, e con
	 * due copie la prossima voce aggiunta ne raggiungerebbe una sola — la
	 * "migrazione a campione" che CLAUDE.md registra dalla Fase 18.
	 *
	 * L'unica differenza è voluta (issue #114): "Impostazioni" c'è solo in
	 * `header`. Nella rail la voce sta già nella nav, a pochi centimetri, e due
	 * ingressi alla stessa pagina sono uno di troppo. Sotto `lg:` invece la
	 * bottom nav non ha Impostazioni e questo menu è l'unica strada: le due
	 * varianti non si vedono mai insieme, quindi a ogni larghezza ne resta una.
	 */
	variant?: "header" | "sidebar";
}

export default function ProfileMenu({
	initials,
	avatarUrl,
	name,
	greeting,
	subtitle,
	variant = "header",
}: ProfileMenuProps) {
	const { t } = useI18n();
	const [open, setOpen] = useState(false);
	const ref = useRef<HTMLDivElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const panelId = useId();
	const sidebar = variant === "sidebar";

	// «Esci» (#341). Lo stato dell'uscita sta qui e non nella tendina, che si
	// smonta chiudendosi: l'esito arriva quando vuole la rete. Finché è in corso
	// la tendina resta aperta e niente la chiude, né Esc, né un tocco fuori, né il
	// comando che l'ha aperta. A uscita non riuscita resta, con la sua frase, e si
	// chiude come sempre.
	const { signOut, pending, message, dismiss } = useSignOut();
	const shown = open || pending;
	function toggle() {
		if (pending) return;
		// La frase è dell'uscita di prima: a tendina riaperta «il servizio non
		// risponde» può non essere più vero.
		if (!open) dismiss();
		setOpen(!open);
	}

	// L'ascoltatore esiste SOLO a menu aperto: chiuso non c'è niente da
	// intercettare.
	useEffect(() => {
		if (!shown || pending) return;
		function onClick(e: MouseEvent) {
			if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
		}
		document.addEventListener("mousedown", onClick);
		return () => document.removeEventListener("mousedown", onClick);
	}, [shown, pending]);

	// Esc chiude e riporta il fuoco sul bottone che l'ha aperto: senza, chi
	// naviga da tastiera resterebbe con il fuoco su una voce appena smontata,
	// cioè sul `<body>`, a ricominciare il giro dall'inizio della pagina.
	// Dalla #165 passa dalla pila comune degli strati, come ogni altro menu: con
	// i pannelli che ora ascoltano Esc anche loro, due ascoltatori separati
	// chiuderebbero tutto ciò che è aperto con un tasto solo.
	useDismissLayer(shown, () => {
		if (pending) return;
		setOpen(false);
		triggerRef.current?.focus();
	});

	// Il passaggio del mouse evidenzia le voci solo nella rail, che esiste solo
	// da `lg:` in su, dove il puntatore è quasi sempre un mouse. La variante
	// della home resta com'era: l'issue #108 non la ridisegna, la sostituisce
	// con la rail sugli schermi larghi. (Sul touch non ci sarebbe comunque un
	// `:hover` appiccicato al dito: in Tailwind v4 `hover:` è già dentro
	// `@media (hover: hover)`.)
	// ⚠️ `bg-surface`, non `bg-control`: in chiaro `--icon-btn-bg` è inchiostro
	// al 7% e SCURISCE la voce sul pannello color carta — uno stato scavato, che
	// si legge come disabilitato. `--surface` schiarisce in entrambi i temi,
	// come l'hover delle voci della nav nella stessa rail (review post-merge #108).
	const itemHover = sidebar ? "hover:bg-surface transition-colors" : "";

	const items = (
		<>
			<ThemeToggle />
			{!sidebar && (
				<Link
					href="/impostazioni"
					onClick={() => setOpen(false)}
					className="flex items-center gap-3 px-4 h-12 border-b border-subtle active:opacity-70"
				>
					<Settings size={16} className="text-secondary" />
					<span className="text-sm font-medium">{t.profileMenu.settings}</span>
				</Link>
			)}
			<button
				type="button"
				onClick={signOut}
				disabled={pending}
				className={`flex items-center gap-3 px-4 h-12 w-full text-left active:opacity-70 disabled:opacity-50 ${itemHover}`}
			>
				<LogOut size={16} style={{ color: "var(--color-aka)" }} />
				<span className="text-sm font-medium" style={{ color: "var(--ink-aka)" }}>
					{t.profileMenu.signOut}
				</span>
			</button>
			{message && (
				<p role="alert" className="px-4 py-3 text-note text-aka-ink">
					{message}
				</p>
			)}
		</>
	);

	if (sidebar) {
		return (
			<div className="relative" ref={ref}>
				{/* Come sulla home è la card INTERA ad aprire il menu, non il solo
				    avatar. NIENTE aria-label, per la stessa ragione: il bottone
				    contiene già nome e conteggio, e un'etichetta li sovrascriverebbe.
				    ⚠️ issue #81 — anello (`ring-border`), non `border`: la card è
				    arrotondata e `--border` è traslucido. Nessun `backdrop-filter`
				    qui (la sfocatura è già della rail), quindi basta un livello. */}
				<button
					ref={triggerRef}
					type="button"
					onClick={toggle}
					aria-haspopup="menu"
					aria-expanded={shown}
					aria-controls={shown ? panelId : undefined}
					className="flex items-center gap-3 w-full h-14 px-3 rounded-inner surface-stone text-left cursor-pointer active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
				>
					{/* Le misure del canvas A2 (Fase 30b): avatar tondo da 36, nome
					    e conteggio in due righe, alto 56 come il segnaposto
					    (`ProfileFooterSkeleton` in Sidebar.tsx). */}
					<Avatar src={avatarUrl} initials={initials} size={36} />
					<span className="min-w-0 flex-1 flex flex-col">
						<span className="text-note font-semibold truncate">{name}</span>
						{subtitle && <span className="text-caption font-normal text-muted truncate">{subtitle}</span>}
					</span>
					<ChevronDown size={16} strokeWidth={1.75} className="text-muted shrink-0" />
				</button>

				{shown && (
					// SOPRA la card e largo quanto lei, cioè quanto il contenuto della
					// rail. `box-shadow-ring` e non `modal-shadow-ring`: quella è
					// un'ombra verso l'ALTO, tarata per un foglio il cui fondo è fuori
					// schermo (vedi la 28d); un pannello che galleggia libero la vuole
					// a caduta, che qui si posa sulla card da cui è uscito.
					// ⚠️ I livelli (issue #81) li tiene `MenuSurface`.
					// ⚠️ z-index: `z-50` vale DENTRO la rail, che è `fixed z-30` con
					// `backdrop-filter` — un contesto di impilamento a sé. Verso il
					// resto dell'app il pannello conta quindi come z-30: il modale
					// transazione e i fogli (`z-50` alla radice) gli restano sopra.
					<MenuSurface
						id={panelId}
						anchor={triggerRef}
						className="absolute left-0 right-0 bottom-full mb-2 z-50"
						radius="rounded-2xl"
						surface="box-shadow-ring"
						glass="bg-modal backdrop-blur-2xl"
					>
						{items}
					</MenuSurface>
				)}
			</div>
		);
	}

	return (
		<div className="relative" ref={ref}>
			{/* Nel mockup è l'intero gruppo avatar+nome ad aprire il menu, non il
			    solo avatar: il chevron accanto al nome è ciò che lo annuncia. */}
			<button
				ref={triggerRef}
				type="button"
				onClick={toggle}
				className="flex items-center gap-3 p-1 -m-1 cursor-pointer active:opacity-70 rounded-2xl"
				// NIENTE aria-label: il bottone contiene già nome e saluto, e un
				// label lo sovrascriverebbe — uno screen reader leggerebbe "Profilo"
				// al posto di "Bentornato, <nome>".
				aria-haspopup="menu"
				aria-expanded={shown}
				aria-controls={shown ? panelId : undefined}
			>
				{/* Le misure della v2 (Fase 30b): avatar da 44, il saluto in testo
				    secondario, il nome come un titolo di sezione. */}
				<Avatar src={avatarUrl} initials={initials} size={44} />
				<span className="text-left min-w-0 flex flex-col gap-0.5">
					{greeting && <span className="block text-note text-muted">{greeting}</span>}
					<span className="flex items-center gap-1 text-section">
						<span className="truncate max-w-48">{name}</span>
						<ChevronDown size={16} strokeWidth={1.75} className="shrink-0" />
					</span>
				</span>
			</button>

			{shown && (
				// Ancorato a sinistra, il lato da cui parte il trigger: altrimenti
				// sulla Home il pannello uscirebbe dallo schermo.
				// ⚠️ I livelli (issue #81) li tiene `MenuSurface`.
				<MenuSurface
					id={panelId}
					anchor={triggerRef}
					className="absolute left-0 top-13 z-50 w-56"
					radius="rounded-2xl"
					surface="modal-shadow-ring"
					glass="bg-modal backdrop-blur-2xl"
				>
					{items}
				</MenuSurface>
			)}
		</div>
	);
}
