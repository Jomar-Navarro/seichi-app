import { createElement } from "react";
import { resolveIcon } from "@/lib/icon-map";

interface CategoryIconProps {
	/** L'id scritto in `categories.icon`. */
	name: string | null | undefined;
	/** 22 nelle righe della v2 (D13); più piccola solo dove il posto è più piccolo. */
	size?: number;
	strokeWidth?: number;
}

/**
 * L'icona di una categoria (D13): al tratto da 1,5, senza pastiglia. Il colore lo
 * mette chi la usa, con l'accento del tipo.
 *
 * Senza un'icona nota, o senza categoria, un punto: la riga resta allineata
 * alle altre e non inventa un disegno. È l'unico ripiego dell'app (#147): prima
 * ogni lista cercava l'icona per conto suo, con un ripiego diverso.
 */
export default function CategoryIcon({ name, size = 22, strokeWidth = 1.5 }: CategoryIconProps) {
	const icon = resolveIcon(name);
	// `createElement` e non `<Icon />`: il componente viene da una mappa di modulo
	// e non nasce qui, ma eslint (`static-components`) non può saperlo.
	if (icon) return createElement(icon, { size, strokeWidth });
	return (
		<span className="flex items-center justify-center" style={{ width: size, height: size }}>
			<span className="w-2 h-2 rounded-full bg-current" />
		</span>
	);
}
