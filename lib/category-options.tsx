import CategoryIcon from "@/components/UI/CategoryIcon";
import type { Category } from "@/types";
import type { Option } from "@/components/UI/Select";

/** Ciò che serve a mostrare una categoria in un `Select`, e niente di più. */
export type CategoryOptionSource = Pick<Category, "id" | "name" | "icon" | "color">;

/**
 * Mappa le categorie in opzioni per il Select (l'icona, nel colore del suo tipo).
 *
 * Con `noneLabel` prepende un'opzione vuota (value "") per permettere di
 * deselezionare — usata dove la categoria è opzionale (es. modifica ricorrenza).
 *
 * ⚠️ L'etichetta arriva dal chiamante (Fase 19), che era un booleano
 * `includeNone` con la stringa "Nessuna categoria" scritta qui dentro. Questo
 * modulo non ha modo di leggere il dizionario — non è un componente e gira anche
 * dal server — e passargliela è più semplice che dargli accesso alla lingua.
 */
export function buildCategoryOptions(
	categories: CategoryOptionSource[],
	noneLabel?: string,
	/** 14 nei moduli di prima, 18 nella casella dei campi della v2 (30d). */
	iconSize = 14,
): Option[] {
	const options: Option[] = categories.map((c) => ({
		value: c.id,
		label: c.name,
		icon: (
			<span className="flex" style={{ color: `var(--color-${c.color})` }}>
				<CategoryIcon name={c.icon} size={iconSize} strokeWidth={iconSize > 14 ? 1.5 : 2} />
			</span>
		),
	}));

	if (!noneLabel) return options;

	return [
		{
			value: "",
			label: noneLabel,
			icon: <span className="w-2.5 h-2.5 rounded-full inline-block bg-muted/50" />,
		},
		...options,
	];
}
