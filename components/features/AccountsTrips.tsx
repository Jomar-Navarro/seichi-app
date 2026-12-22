"use client";

import CommandRow from "@/components/UI/CommandRow";
import LoadError from "@/components/UI/LoadError";
import SectionTitle from "@/components/UI/SectionTitle";
import { StoneGroup } from "@/components/UI/Surface";
import TextAction from "@/components/UI/TextAction";
import { DIRECTION_ARROW } from "@/lib/transaction-utils";
import { PlaneIcon } from "@/lib/seichi-icons";
import type { TripSummary } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import TripRow from "./TripRow";

/**
 * «Viaggi» in fondo a Conti (#305), sempre: sul telefono è l'ingresso, perché la barra in
 * basso è piena. Mostra quelli aperti, che contano nel saldo; gli altri sono dietro «Vedi tutti».
 */
export default function AccountsTrips({ trips, titleId }: { trips: TripSummary[] | null; titleId: string }) {
	const { t } = useI18n();
	const open = trips?.filter((trip) => !trip.closed) ?? [];

	return (
		<section aria-labelledby={titleId} className="mt-8">
			<SectionTitle
				id={titleId}
				action={
					(trips === null || trips.length > 0) && (
						<TextAction href="/viaggi" className="-my-3">
							{t.trips.seeAll} {DIRECTION_ARROW}
						</TextAction>
					)
				}
			>
				{t.trips.title}
			</SectionTitle>
			{trips === null ? (
				<LoadError variant="group" message={t.trips.loadError} />
			) : (
				<StoneGroup>
					{open.length > 0 ? (
						open.map((trip) => <TripRow key={trip.id} trip={trip} show="position" />)
					) : (
						<CommandRow icon={<PlaneIcon size={22} strokeWidth={1.5} />} label={t.trips.none} trailing="page" href="/viaggi" />
					)}
				</StoneGroup>
			)}
		</section>
	);
}
