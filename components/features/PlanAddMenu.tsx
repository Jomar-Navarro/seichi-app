"use client";

import { Pencil } from "lucide-react";
import type { PlanCategory } from "@/app/(main)/pianifica/plan-data";
import { useI18n } from "./I18nProvider";
import CategoryIcon from "@/components/UI/CategoryIcon";
import ChoiceMenu, { type ChoiceMenuOption } from "@/components/UI/ChoiceMenu";
import { InSheetLayer } from "@/components/UI/SheetLayer";
import { PLAN_ITEM_TYPES, type PlanRow, type PlanSide, type PlanType } from "@/lib/plan";

/* Per intero: lo scanner di Tailwind legge il testo, non il codice. */
const TYPE_ICON: Record<PlanType, string> = {
	entrata: "flex text-midori",
	spesa: "flex text-aka",
	abbonamento: "flex text-murasaki",
	risparmio: "flex text-kin",
	investimento: "flex text-ao",
};

/** Non è un uuid: non si confonde con una categoria. */
const FREE = "libera";

interface PlanAddMenuProps {
	anchor: HTMLElement;
	side: PlanSide;
	label: string;
	rows: PlanRow[];
	categories: PlanCategory[];
	/** `null`: una riga libera. */
	onPick: (category: PlanCategory | null) => void;
	onClose: (refocus: boolean) => void;
}

/** Che cosa aggiungere dalla tabella: le categorie non ancora nel piano, o un nome scritto a mano. */
export default function PlanAddMenu({ anchor, side, label, rows, categories, onPick, onClose }: PlanAddMenuProps) {
	const { t } = useI18n();
	const used = new Set(rows.map((r) => r.category_id));
	const types: readonly PlanType[] = side === "soldi" ? ["entrata"] : PLAN_ITEM_TYPES;

	const options: ChoiceMenuOption[] = types.flatMap((type) =>
		categories
			.filter((c) => c.type === type && !used.has(c.id))
			.map((c) => ({
				value: c.id,
				label: c.name,
				group: type === "entrata" ? undefined : t.plan.groups[type],
				icon: (
					<span className={TYPE_ICON[type]}>
						<CategoryIcon name={c.icon} size={20} />
					</span>
				),
			})),
	);
	options.push({
		value: FREE,
		label: t.plan.typeName,
		divider: options.length > 0,
		icon: <Pencil size={20} strokeWidth={1.5} aria-hidden className="text-muted shrink-0" />,
	});

	return (
		// Fuori dal `@container` della tabella: vedi `TableRow`.
		<InSheetLayer>
			<ChoiceMenu
				anchor={anchor}
				width="anchor"
				label={label}
				options={options}
				selected=""
				onSelect={(value) => onPick(categories.find((c) => c.id === value) ?? null)}
				onClose={onClose}
			/>
		</InSheetLayer>
	);
}
