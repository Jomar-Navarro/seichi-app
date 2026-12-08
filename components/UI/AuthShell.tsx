import type { ReactNode } from "react";
import Enso from "@/components/UI/Enso";

/**
 * La cornice delle pagine dove l'app si presenta (Fase 30g, scheda
 * `presentazione.md` §2): benvenuto, accesso, recupero, esiti, onboarding.
 *
 * Il fondo è la carta con i due aloni, che respirano piano e stanno fermi con
 * `prefers-reduced-motion` (`.circle-1` e `.circle-3`, `globals.css`): sono
 * l'unico colore decorativo dell'app, e stanno solo qui (D8). Sopra, una
 * colonna: sul telefono il margine di pagina (20) e tutta la larghezza; dal
 * computer una colonna larga 400 centrata nella finestra, senza pannello del
 * marchio né card (§2: il computer aggiunge colonne quando c'è da riempirle, e
 * qui non c'è). `wide` la porta a 760: le categorie, che in 400 non stanno su
 * due colonne.
 *
 * Sugli schermi molto grandi la colonna cresce con `zoom` (`.auth-scale`) e
 * dietro compare la filigrana dell'ensō (`.auth-watermark`), in `globals.css`.
 *
 * I figli stanno in un contenitore flessibile in colonna: uno spazio che
 * cresce (`Spacer`) spinge il bottone in fondo allo schermo sul telefono, e dal
 * computer diventa 32 fissi, perché lì il bottone segue il contenuto.
 *
 * ⚠️ Niente `overflow-x-hidden` sul contenitore dei figli: ritaglia anche in
 * verticale (`stili.md`). Gli aloni escono dal bordo, e li ritaglia la cornice
 * con `overflow-clip`, non `overflow-hidden`: quest'ultimo resta uno scorrevole
 * a livello di programma, e il fuoco su un campo (o `scrollIntoView`) lo
 * spostava di 19px a destra, dove sta l'alone. Trovato nel collaudo della 30g.
 */
export default function AuthShell({
	children,
	wide = false,
	center = false,
}: {
	children: ReactNode;
	/** La colonna da 760 invece che da 400, dal computer. */
	wide?: boolean;
	/** Sul computer il contenuto sta al centro della finestra, non in alto. */
	center?: boolean;
}) {
	return (
		<div className="relative z-1 flex-1 min-h-dvh flex flex-col overflow-clip">
			<div aria-hidden className="circle-1" />
			<div aria-hidden className="circle-3" />
			<Enso decorative size={100} className="auth-watermark" />

			<main
				className={`auth-scale relative flex-1 flex flex-col w-full mx-auto px-5 pt-14 pb-[max(2rem,env(safe-area-inset-bottom))] lg:py-12 ${
					wide ? "lg:max-w-190" : "lg:max-w-100"
				} ${center ? "lg:justify-center" : ""}`}
			>
				{children}
			</main>
		</div>
	);
}

/**
 * Il marchio da 40, il titolo di pagina e, quando serve, una frase: l'inizio di
 * ogni pagina con un modulo (§2). A sinistra; `centered` per le pagine di esito.
 * Una frase sola (§2.4): `description` è una stringa, non una lista.
 */
export function AuthHeading({
	title,
	description,
	centered = false,
	mark = true,
}: {
	title: string;
	description?: ReactNode;
	centered?: boolean;
	/** Senza il marchio: i passi 2 e 3 dell'onboarding cominciano dal titolo. */
	mark?: boolean;
}) {
	return (
		<div className={centered ? "flex flex-col items-center text-center" : ""}>
			{mark && <Enso size={40} />}
			<h1 className={`text-title ${mark ? "mt-6" : ""}`}>{title}</h1>
			{description && <p className="mt-2 text-body text-muted">{description}</p>}
		</div>
	);
}

/** Lo spazio che spinge ciò che segue in fondo (telefono) o lo stacca di 32 (computer). */
export function Spacer() {
	return <div aria-hidden className="flex-1 min-h-6 lg:flex-none lg:min-h-0 lg:h-8" />;
}
