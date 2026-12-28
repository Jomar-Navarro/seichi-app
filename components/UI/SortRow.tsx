"use client";

import { GripVertical } from "lucide-react";
import type { ReactNode } from "react";
import { useI18n } from "@/components/features/I18nProvider";
import { fill } from "@/lib/i18n/format";
import { SORT_ROW_ATTR, type GripProps } from "./useSortable";

/**
 * Una riga che si può spostare (#345), figlia di un `StoneGroup` dentro l'elenco di `useSortable`.
 * Presa, si alza: più chiara, larga 4 punti in più per parte, con la sua ombra. Da ferma no, o il
 * gruppo si potrebbe scorrere di quei 4 punti: lo faceva il fuoco messo su un suo campo (#372).
 */
export function SortRow({ id, className = "", children }: { id: string; className?: string; children: ReactNode }) {
	return (
		<div {...{ [SORT_ROW_ATTR]: id }} className={`relative isolate data-lifted:z-10 ${className}`}>
			<span
				aria-hidden
				className="absolute -z-10 inset-0 in-data-lifted:-inset-x-1 rounded-inner surface-lifted opacity-0 transition-opacity in-data-lifted:opacity-100"
			/>
			{children}
		</div>
	);
}

/** La maniglia: si trascina, e con la tastiera sposta la riga con le frecce. */
export function SortGrip({ name, className = "", ...grip }: { name: string; className?: string } & GripProps) {
	const { t } = useI18n();
	return (
		<button
			type="button"
			aria-label={fill(t.common.move, { name })}
			aria-keyshortcuts="ArrowUp ArrowDown"
			{...grip}
			className={`shrink-0 self-center w-11 h-11 flex items-center justify-center rounded-inner text-muted cursor-grab active:cursor-grabbing touch-none select-none scroll-my-24 focus-visible:outline-2 focus-visible:outline-foreground ${className}`}
		>
			<GripVertical size={20} strokeWidth={1.75} aria-hidden />
		</button>
	);
}
