import { ENSO_PATH } from "@/lib/enso";

/**
 * Il marchio (v2, D7): l'ensō, da solo, senza riquadro, nell'inchiostro
 * principale (`currentColor`: lo colora il testo che lo contiene).
 *
 * Due misure: 72 nel benvenuto e nello sblocco, dove il marchio è la pagina;
 * 40 dove c'è un modulo e nella barra laterale. Il disegno sta in `lib/enso.ts`.
 *
 * «Seichi» non si traduce: è il nome. `decorative` lo nasconde ai lettori di
 * schermo quando il nome è già scritto accanto (benvenuto, barra laterale).
 */
export default function Enso({
	size = 40,
	decorative = false,
	className = "",
}: {
	size?: number;
	decorative?: boolean;
	className?: string;
}) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 100 100"
			fill="currentColor"
			role={decorative ? undefined : "img"}
			aria-label={decorative ? undefined : "Seichi"}
			aria-hidden={decorative ? true : undefined}
			className={`shrink-0 text-foreground ${className}`}
		>
			<path d={ENSO_PATH} />
		</svg>
	);
}
