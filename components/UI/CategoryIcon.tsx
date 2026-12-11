import { GOAL_ICON_MAP } from "@/lib/goal-icons";
import { ICON_MAP } from "@/lib/icon-map";

/**
 * L'icona di una categoria in una riga della v2 (D13): Lucide a 22, tratto 1,5,
 * senza pastiglia. Il colore lo mette la riga, con l'accento del tipo.
 *
 * Senza un'icona nota, o senza categoria, un punto: la riga resta allineata
 * alle altre e non inventa un disegno.
 *
 * Le due mappe hanno chiavi diverse (`TrendingUp` le categorie, `trending-up`
 * gli obiettivi), quindi l'ordine fra loro non decide niente. Scritta a mano in
 * ogni lista, la stessa categoria poteva prendere due icone.
 */
export default function CategoryIcon({ name }: { name: string | null | undefined }) {
	const Icon = name ? (ICON_MAP[name] ?? GOAL_ICON_MAP[name]) : undefined;
	if (Icon) return <Icon size={22} strokeWidth={1.5} />;
	return (
		<span className="w-5.5 h-5.5 flex items-center justify-center">
			<span className="w-2 h-2 rounded-full bg-current" />
		</span>
	);
}
