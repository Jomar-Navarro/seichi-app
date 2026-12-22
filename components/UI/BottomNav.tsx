"use client";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "@/components/features/I18nProvider";
import { useNavHidden } from "./useNavVisibility";
import { useNavTarget } from "./useNavTarget";
import { NAV_ITEMS } from "./navItems";
import Pebble from "./Pebble";

const BAR_ITEMS = NAV_ITEMS.filter((item) => item.bar);

/** La colonna di ogni voce: al centro c'è il «+». */
const COLUMN = [0, 1, 3, 4];

/**
 * La distanza della barra dal bordo dello schermo (#260).
 *
 * I 24 del canvas sono misurati da un telefono senza safe area. Sommati alla
 * safe area (#242) facevano 58 su un iPhone con l'indicatore Home, e la barra
 * galleggiava a metà. L'indicatore però occupa solo i 13 px più in basso: a
 * 24 dal bordo vero la barra gli sta sopra, lontana dal gesto, com'era la
 * richiesta della #86 (che la vedeva a filo, dietro l'indicatore).
 *
 * La safe area resta un minimo, meno 10: dove è più alta di 34 la barra sale
 * con lei e lascia all'indicatore lo stesso spazio.
 */
const NAV_BOTTOM = "max(24px, calc(env(safe-area-inset-bottom) - 10px))";

/**
 * La barra in basso del telefono (Fase 30b, D11): vetro sospeso sopra il fondo,
 * a 16 dai lati e a 24 dal bordo dello schermo (`NAV_BOTTOM`), cinque colonne
 * uguali — Home, Movimenti, il «+», Conti, Obiettivi.
 *
 * - Il «+» è il bottone principale della schermata (v2 §8): pieno,
 *   nell'inchiostro principale, al centro e un poco più grande delle voci. Non
 *   esce più sopra la barra: dentro i suoi 68 ci sta, e la barra può
 *   ritagliare il suo vetro senza tagliarlo.
 * - La voce attiva si riconosce dal fondo e dal peso del testo, senza pallini.
 *   Il fondo scivola sulla voce toccata appena la si tocca (`Pebble`,
 *   `useNavTarget`), prima che il server risponda.
 *
 * Sparisce insieme alla barra laterale (`useNavHidden`): rotte-documento e
 * flussi a schermo intero, come il wizard del PIN.
 *
 * ⚠️ `no-print`: un elemento fisso in stampa si ripete su ogni foglio (23b).
 */
export default function BottomNav() {
	const { openTransactionModal } = useUIStore();
	const { current, lit: litPage, go } = useNavTarget();
	// Viaggi sul telefono sta dentro Conti (#305): la barra non ha una voce sua.
	const lit = (href: string) => litPage(href) || (href === "/conti" && litPage("/viaggi"));
	const { t } = useI18n();
	const hidden = useNavHidden();

	if (hidden) return null;

	const link = ({ href, icon: Icon, key }: (typeof BAR_ITEMS)[number]) => {
		return (
			<Link
				key={href}
				href={href}
				onNavigate={go(href)}
				aria-current={current(href) ? "page" : undefined}
				className={`relative h-13 mx-0.5 rounded-full flex flex-col items-center justify-center gap-1 text-caption transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground ${
					lit(href) ? "font-semibold text-foreground" : "text-muted"
				}`}
			>
				<Icon size={20} strokeWidth={1.5} aria-hidden />
				{t.nav[key]}
			</Link>
		);
	};

	const litItem = BAR_ITEMS.findIndex((item) => lit(item.href));

	return (
		<>
			{/*
				Il velo (#260): sfoca e sfuma il contenuto che scorre sotto e intorno
				alla barra, dal bordo dello schermo a un poco sopra di lei. Senza, il
				contenuto nitido si legge fra i lati della barra e il bordo. Sfuma
				verso `--background-secondary`, come il velo di prima della #242: in
				scuro è il sumi pieno del fondo, in chiaro un beige appena più scuro
				del fondo in basso (#e2ded4 contro #e6dfd1), che sotto la sfocatura
				non fa banda. Sotto la barra (z 39), e non prende i tocchi.

				Movimento ridotto: niente da dichiarare, è fermo; non anima e non
				segue lo scorrimento.
			*/}
			<div
				aria-hidden
				data-recede="bar"
				className="no-print lg:hidden fixed inset-x-0 bottom-0 h-30 z-39 pointer-events-none backdrop-blur-2xl"
				style={{
					WebkitMaskImage: "linear-gradient(to top, black 40%, transparent 100%)",
					maskImage: "linear-gradient(to top, black 40%, transparent 100%)",
					background:
						"linear-gradient(to top, color-mix(in srgb, var(--background-secondary) 92%, transparent) 0%, color-mix(in srgb, var(--background-secondary) 40%, transparent) 55%, transparent 100%)",
				}}
			/>
			{/*
				TRE livelli (issue #81, `stili.md`): il guscio arrotonda e ritaglia e
				porta il materiale di ciò che galleggia (fondo e ombra: un'ombra non la
				ritaglia il proprio `overflow`), il vetro sfoca, il contenuto sta sopra.
			*/}
			{/* #280 — il velo e la barra arretrano con la pagina dietro un foglio
			    (`data-recede`): restando ferme, sarebbero più larghe di lei. */}
			<nav
				aria-label={t.nav.label}
				data-recede="bar"
				className="no-print lg:hidden fixed left-4 right-4 z-40 h-17 rounded-full overflow-hidden surface-float"
				style={{ bottom: NAV_BOTTOM }}
			>
				<div aria-hidden className="absolute inset-0 backdrop-blur-xl" />
				<div className="relative h-full px-2 grid grid-cols-5 items-center">
					{/* 8 ai lati come il `px-2` della griglia, 8 sopra e sotto: 68 meno i 52 di una voce. */}
					<Pebble
						index={litItem === -1 ? null : COLUMN[litItem]}
						axis="x"
						size="20%"
						shape="h-full mx-0.5 rounded-full"
						className="inset-2"
					/>
					{BAR_ITEMS.slice(0, 2).map(link)}
					<button
						type="button"
						onClick={() => openTransactionModal()}
						aria-label={t.nav.addTransaction}
						// Il collaudo trova il «+» da qui (`newMovement`, `hold.ts`).
						data-fab
						className="relative justify-self-center w-14 h-14 rounded-full flex items-center justify-center bg-cta text-cta-text shadow-[var(--shadow-glass)] cursor-pointer press-small focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
					>
						<Plus size={24} strokeWidth={1.75} aria-hidden />
					</button>
					{BAR_ITEMS.slice(2).map(link)}
				</div>
			</nav>
		</>
	);
}
