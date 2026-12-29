"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Settings, LogOut, ChevronDown, SunMoon } from "lucide-react";
import Avatar from "@/components/UI/Avatar";
import MenuSurface from "@/components/UI/MenuSurface";
import ThemePicker from "@/components/UI/ThemePicker";
import { useMenuDismiss } from "@/components/UI/useMenuDismiss";
import { AccountMenuRows } from "./DeviceAccountRow";
import SignInSheet from "./SignInSheet";
import { useDeviceAccounts } from "./DeviceAccountsProvider";
import ExitDialog from "./ExitDialog";
import { useI18n } from "./I18nProvider";
import { useAccountSwitch } from "./useAccountSwitch";
import { useExit } from "./useExit";

interface ProfileMenuProps {
	initials: string;
	/** Foto profilo, se caricata — altrimenti si mostrano le iniziali */
	avatarUrl?: string | null;
	/** Nome accanto all'avatar. */
	name: string;
	/**
	 * Riga sopra il nome: il saluto per ora del giorno (`HomeGreeting`), un
	 * componente perché l'ora è quella del browser.
	 */
	greeting?: ReactNode;
}

/**
 * Il menu del profilo, in cima alla home del telefono: gli altri account, se ce ne sono (#292), tema,
 * Impostazioni ed «Esci».
 * Sotto `lg:` è l'unica strada per Impostazioni, che nella barra in basso non c'è (#114).
 * Sul computer le stesse cose stanno a vista nella barra laterale (#295).
 */
export default function ProfileMenu({ initials, avatarUrl, name, greeting }: ProfileMenuProps) {
	const { t } = useI18n();
	const panelId = useId();
	const themeId = useId();
	const { others } = useDeviceAccounts();
	const [open, setOpen] = useState(false);
	const ref = useRef<HTMLDivElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	function close() {
		setOpen(false);
		triggerRef.current?.focus();
	}

	// «Esci» (#341) e il passaggio a un altro account. Il loro stato sta qui e non nella tendina, che si
	// smonta chiudendosi: l'esito può arrivare secondi dopo. Finché sono in corso la tendina resta aperta
	// e niente la chiude, né Esc, né un tocco fuori, né il comando che l'ha aperta. A non riuscita
	// resta, con la sua frase, e si chiude come sempre. Il foglio e la domanda prendono il suo posto.
	const accounts = useAccountSwitch(close);
	const exit = useExit(close);
	const held = (exit.pending && !exit.asking) || accounts.goingTo !== null;
	const shown = open || held;
	useMenuDismiss({ ref, shown, held, onOutside: () => setOpen(false), onEscape: close });
	function toggle() {
		if (held) return;
		// La frase è di prima: a tendina riaperta «il servizio non risponde» può non essere più vero.
		if (!shown) {
			exit.dismiss();
			accounts.dismiss();
		}
		setOpen(!shown);
	}
	// Con le righe degli account le icone si allineano alle loro foto.
	const iconBox = others.length ? "w-8 flex justify-center shrink-0" : "shrink-0";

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
					className={`absolute left-0 top-13 z-50 ${others.length ? "w-72" : "w-60"}`}
					radius="rounded-2xl"
					surface="modal-shadow-ring"
					glass="bg-modal backdrop-blur-2xl"
				>
					<AccountMenuRows accounts={accounts} />
					{/* Lo stesso controllo di Impostazioni e della barra laterale, a icone (#295). */}
					<div className={`flex items-center gap-3 pl-4 pr-2 h-14 border-b border-subtle ${others.length ? "border-t" : ""}`}>
						<span className={iconBox}>
							<SunMoon size={16} className="text-secondary" aria-hidden />
						</span>
						<span id={themeId} className="flex-1 text-sm font-medium">
							{t.theme.label}
						</span>
						<ThemePicker variant="icons" labelledBy={themeId} />
					</div>
					<Link
						href="/impostazioni"
						onClick={() => setOpen(false)}
						className="flex items-center gap-3 px-4 h-12 border-b border-subtle active:opacity-70"
					>
						<span className={iconBox}>
							<Settings size={16} className="text-secondary" />
						</span>
						<span className="text-sm font-medium">{t.profileMenu.settings}</span>
					</Link>
					<button
						type="button"
						onClick={exit.exit}
						disabled={held}
						className="flex items-center gap-3 px-4 h-12 w-full text-left active:opacity-70 disabled:opacity-50"
					>
						<span className={iconBox}>
							<LogOut size={16} style={{ color: "var(--color-aka)" }} />
						</span>
						<span className="text-sm font-medium" style={{ color: "var(--ink-aka)" }}>
							{t.profileMenu.signOut}
						</span>
					</button>
					{exit.message && (
						<p role="alert" className="px-4 py-3 text-note text-aka-ink">
							{exit.message}
						</p>
					)}
				</MenuSurface>
			)}
			{accounts.sheet && <SignInSheet account={accounts.sheet.account} onClose={accounts.closeSheet} />}
			{exit.asking && (
				<ExitDialog
					exit={{
						...exit,
						// Chiusa con l'uscita in corso: l'esito si leggerà nella tendina.
						stopAsking: () => {
							exit.stopAsking();
							if (exit.pending) setOpen(true);
						},
					}}
					name={name}
				/>
			)}
		</div>
	);
}
