"use client";
import { Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "@/components/features/I18nProvider";
import { useNavHidden } from "./useNavVisibility";
import { NAV_ITEMS, isNavActive } from "./navItems";

const BAR_ITEMS = NAV_ITEMS.filter((item) => item.bar);

/**
 * La barra in basso del telefono (Fase 30b, D11): vetro sospeso sopra il fondo,
 * a 16 dai lati e 24 dal bordo più la safe area, cinque colonne uguali —
 * Home, Movimenti, il «+», Conti, Obiettivi.
 *
 * - Il «+» è il bottone principale della schermata (v2 §8): pieno,
 *   nell'inchiostro principale, al centro e un poco più grande delle voci. Non
 *   esce più sopra la barra: dentro i suoi 68 ci sta, e la barra può
 *   ritagliare il suo vetro senza tagliarlo.
 * - La voce attiva si riconosce dal fondo e dal peso del testo, senza pallini.
 *
 * Sparisce insieme alla barra laterale (`useNavHidden`): rotte-documento e
 * flussi a schermo intero, come il wizard del PIN.
 *
 * ⚠️ `no-print`: un elemento fisso in stampa si ripete su ogni foglio (23b).
 */
export default function BottomNav() {
	const { openTransactionModal } = useUIStore();
	const pathname = usePathname();
	const { t } = useI18n();
	const hidden = useNavHidden();

	if (hidden) return null;

	const link = ({ href, icon: Icon, key }: (typeof BAR_ITEMS)[number]) => {
		const active = isNavActive(pathname, href);
		return (
			<Link
				key={href}
				href={href}
				aria-current={active ? "page" : undefined}
				className={`h-13 mx-0.5 rounded-full flex flex-col items-center justify-center gap-1 text-caption focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground ${
					active ? "bg-selected font-semibold text-foreground" : "text-muted"
				}`}
			>
				<Icon size={20} strokeWidth={1.5} aria-hidden />
				{t.nav[key]}
			</Link>
		);
	};

	return (
		/*
			TRE livelli (issue #81, `stili.md`): il guscio arrotonda e ritaglia e
			porta il materiale di ciò che galleggia (fondo e ombra: un'ombra non la
			ritaglia il proprio `overflow`), il vetro sfoca, il contenuto sta sopra.
		*/
		<nav
			aria-label={t.nav.label}
			className="no-print lg:hidden fixed left-4 right-4 z-40 h-17 rounded-full overflow-hidden surface-float"
			// 24 dal bordo, più la zona del gesto di un telefono con l'indicatore (#86).
			style={{ bottom: "calc(24px + env(safe-area-inset-bottom))" }}
		>
			<div aria-hidden className="absolute inset-0 backdrop-blur-xl" />
			<div className="relative h-full px-2 grid grid-cols-5 items-center">
				{BAR_ITEMS.slice(0, 2).map(link)}
				<button
					type="button"
					onClick={() => openTransactionModal()}
					aria-label={t.nav.addTransaction}
					// Il collaudo trova il «+» da qui (`newMovement`, `hold.ts`).
					data-fab
					className="justify-self-center w-14 h-14 rounded-full flex items-center justify-center bg-cta text-cta-text shadow-[var(--shadow-glass)] cursor-pointer active:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
				>
					<Plus size={24} strokeWidth={1.75} aria-hidden />
				</button>
				{BAR_ITEMS.slice(2).map(link)}
			</div>
		</nav>
	);
}
