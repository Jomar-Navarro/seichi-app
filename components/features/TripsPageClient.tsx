"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import EmptyGroup from "@/components/UI/EmptyGroup";
import PageHeader from "@/components/UI/PageHeader";
import SectionTitle from "@/components/UI/SectionTitle";
import { StoneGroup } from "@/components/UI/Surface";
import TextAction from "@/components/UI/TextAction";
import type { TripSummary } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import TripRow from "./TripRow";
import TripSheet from "./TripSheet";

interface TripsPageClientProps {
	trips: TripSummary[];
	/** L'elenco accanto al viaggio, da 1280: il titolo scende a `h2`, gli id hanno un prefisso. */
	rail?: boolean;
	currentId?: string | null;
}

/** `/viaggi` (#305, scheda `viaggi.md` § 4): in corso sopra, chiusi sotto. */
export default function TripsPageClient({ trips, rail = false, currentId = null }: TripsPageClientProps) {
	const { t } = useI18n();
	const [creating, setCreating] = useState(false);
	const sections = [
		{ key: "open", title: t.trips.open, trips: trips.filter((trip) => !trip.closed) },
		{ key: "closed", title: t.trips.closedTitle, trips: trips.filter((trip) => trip.closed) },
	].filter((section) => section.trips.length > 0);

	return (
		<div className="flex flex-col flex-1">
			<PageHeader
				title={t.trips.title}
				as={rail ? "h2" : "h1"}
				// Sul telefono Viaggi si apre da Conti; sul computer ha la sua voce.
				backHref="/conti"
				backPhoneOnly
				action={
					trips.length > 0 && (
						<TextAction size="body" onClick={() => setCreating(true)} className="gap-1.5 -mr-1 px-1">
							<Plus size={18} strokeWidth={1.75} aria-hidden />
							{t.trips.newTitle}
						</TextAction>
					)
				}
			/>

			{trips.length === 0 && (
				<EmptyGroup
					className="mt-6"
					title={t.trips.emptyTitle}
					description={t.trips.emptyDescription}
					actionLabel={t.trips.newTitle}
					onAction={() => setCreating(true)}
				/>
			)}
			{sections.map((section, i) => {
				const titleId = `${rail ? "elenco-" : ""}trips-${section.key}-title`;
				return (
					<section key={section.key} aria-labelledby={titleId} className={i === 0 ? "mt-6" : "mt-8"}>
						<SectionTitle id={titleId}>{section.title}</SectionTitle>
						<StoneGroup>
							{section.trips.map((trip) => (
								<TripRow key={trip.id} trip={trip} current={trip.id === currentId} />
							))}
						</StoneGroup>
					</section>
				);
			})}

			{creating && <TripSheet trip={null} onClose={() => setCreating(false)} />}
		</div>
	);
}
