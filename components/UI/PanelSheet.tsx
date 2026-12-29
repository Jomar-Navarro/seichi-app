"use client";

import { X } from "lucide-react";
import { useId, type ReactNode } from "react";
import { useI18n } from "@/components/features/I18nProvider";
import BottomSheetShell from "./BottomSheetShell";

/** Il guscio di un pannello breve: il titolo, al più un comando, la X, e sotto i suoi campi. */
export default function PanelSheet({
	title,
	subtitle,
	action,
	onClose,
	children,
}: {
	title: string;
	subtitle?: string;
	action?: ReactNode;
	onClose: () => void;
	children: ReactNode;
}) {
	const { t } = useI18n();
	const titleId = useId();
	return (
		<BottomSheetShell onClose={onClose} titleId={titleId} material="v2">
			<div className="flex items-center gap-1 shrink-0">
				<div className="flex-1 min-w-0">
					<h2 id={titleId} className="text-section wrap-break-word">
						{title}
					</h2>
					{subtitle && <p className="text-note text-muted line-clamp-2 wrap-break-word">{subtitle}</p>}
				</div>
				{action}
				<button
					type="button"
					onClick={onClose}
					aria-label={t.common.close}
					className="w-11 h-11 -mr-3 shrink-0 flex items-center justify-center rounded-full text-foreground cursor-pointer press-small active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
				>
					<X size={20} strokeWidth={1.75} />
				</button>
			</div>
			{children}
		</BottomSheetShell>
	);
}
