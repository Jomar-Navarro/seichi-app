"use client";

import { useState } from "react";
import PageHeader from "@/components/UI/PageHeader";
import type { Trip, TripTask } from "@/lib/trips";
import GiftPeopleSheet from "./GiftPeopleSheet";
import { useI18n } from "./I18nProvider";
import TripTasks from "./TripTasks";
import TripTaskSheet from "./TripTaskSheet";

/** I promemoria di un viaggio, sul telefono mentre si viaggia (#312): prima di partire stanno nella pagina. */
export default function TripRemindersClient({ trip }: { trip: Trip }) {
	const { t } = useI18n();
	const [panel, setPanel] = useState<TripTask | "people" | null>(null);
	const close = () => setPanel(null);
	return (
		<>
			<PageHeader title={t.trips.tasks.titleAll} backHref={`/viaggi/${trip.id}`} />
			<p className="mt-1 text-note text-muted">{trip.name}</p>
			<TripTasks trip={trip} onEdit={setPanel} onPeople={() => setPanel("people")} className="mt-6 flex" />
			{panel === "people" && <GiftPeopleSheet saved={trip.giftPeople} onClose={close} />}
			{panel !== null && panel !== "people" && <TripTaskSheet key={panel.id} trip={trip} task={panel} onClose={close} />}
		</>
	);
}
