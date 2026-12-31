"use client";

import { useEffect, useRef, useState } from "react";
import PageHeader from "@/components/UI/PageHeader";
import { SORT_ROW_ATTR } from "@/components/UI/useSortable";
import { prefersReducedMotion } from "@/lib/motion";
import type { Trip, TripLeg, TripTask } from "@/lib/trips";
import GiftPeopleSheet from "./GiftPeopleSheet";
import { useI18n } from "./I18nProvider";
import TripGiftAlertSheet from "./TripGiftAlertSheet";
import TripTasks from "./TripTasks";
import TripTaskSheet from "./TripTaskSheet";

type Panel = { kind: "task"; task: TripTask } | { kind: "people" } | { kind: "alert"; leg: TripLeg };

/**
 * I promemoria di un viaggio, sul telefono mentre si viaggia (#312): prima di partire stanno nella pagina.
 * `row` e `list` li porta un avviso (#394): la riga, o l'elenco di regali, di cui parla.
 */
export default function TripRemindersClient({ trip, row, list }: { trip: Trip; row: string | null; list: string | null }) {
	const { t } = useI18n();
	const [panel, setPanel] = useState<Panel | null>(null);
	const root = useRef<HTMLDivElement>(null);
	const close = () => setPanel(null);

	useEffect(() => {
		if (!root.current || (!row && !list)) return;
		// Una cosa tolta nel frattempo non c'è: resta la pagina, dall'inizio.
		return row ? pointAt(root.current, `[${SORT_ROW_ATTR}="${CSS.escape(row)}"]`, "center") : pointAt(root.current, `[data-gift-list="${CSS.escape(list ?? "")}"]`, "start");
	}, [row, list]);

	return (
		<div ref={root}>
			<PageHeader title={t.trips.tasks.titleAll} backHref={`/viaggi/${trip.id}`} />
			<p className="mt-1 text-note text-muted">{trip.name}</p>
			<TripTasks
				trip={trip}
				onEdit={(task) => setPanel({ kind: "task", task })}
				onPeople={() => setPanel({ kind: "people" })}
				onAlert={(leg) => setPanel({ kind: "alert", leg })}
				className="mt-6 flex"
			/>
			{panel?.kind === "people" && <GiftPeopleSheet saved={trip.giftPeople} onClose={close} />}
			{panel?.kind === "alert" && <TripGiftAlertSheet trip={trip} leg={panel.leg} onClose={close} />}
			{panel?.kind === "task" && <TripTaskSheet key={panel.task.id} trip={trip} task={panel.task} onClose={close} />}
		</div>
	);
}

const POINT_MS = 1800;

/** Porta in vista ciò di cui parla l'avviso, lo tiene acceso un momento e ci mette il fuoco. */
function pointAt(root: HTMLElement, selector: string, block: ScrollLogicalPosition): (() => void) | undefined {
	const target = root.querySelector<HTMLElement>(selector);
	if (!target) return;
	const show = () => {
		target.scrollIntoView({ block });
		const lit = "var(--selected)";
		// Con meno movimento si spegne di colpo invece di sfumare: dire quale riga è resta utile.
		target.animate([{ backgroundColor: lit }, { backgroundColor: lit, offset: prefersReducedMotion() ? 1 : 0.8 }, { backgroundColor: "transparent" }], POINT_MS);
		target.querySelector<HTMLElement>("[role=checkbox]")?.focus({ preventScroll: true, focusVisible: false });
	};
	// Sotto il velo del PIN non lo vedrebbe nessuno: si aspetta che si apra.
	const veiled = target.closest<HTMLElement>("[inert]");
	if (!veiled) {
		show();
		return;
	}
	const opened = new MutationObserver(() => {
		if (veiled.inert) return;
		opened.disconnect();
		show();
	});
	opened.observe(veiled, { attributes: true, attributeFilter: ["inert"] });
	return () => opened.disconnect();
}
