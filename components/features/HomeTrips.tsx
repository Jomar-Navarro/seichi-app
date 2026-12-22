"use client";

import Button from "@/components/UI/Button";
import { StoneGroup } from "@/components/UI/Surface";
import Link from "next/link";
import { formatMoney } from "@/lib/i18n/format";
import { PlaneIcon } from "@/lib/seichi-icons";
import { newTripExpenseHref } from "@/lib/trips";
import HideableAmount from "./HideableAmount";
import { useI18n } from "./I18nProvider";

/**
 * I viaggi aperti, in home sotto il vetro (#305): la mia posizione e «Aggiungi spesa», il
 * gesto che in viaggio si fa più spesso. La riga apre il viaggio.
 */
export default function HomeTrips({ trips }: { trips: { id: string; name: string; balance: number }[] }) {
	const { t, locale, currency } = useI18n();

	return (
		<section aria-label={t.trips.title}>
			<StoneGroup>
				{trips.map((trip) => {
					// L'occhio della home copre la cifra e lascia la frase.
					const [before, after] = (trip.balance < 0 ? t.trips.oweAmount : t.trips.owedAmount).split("{amount}");
					return (
						<div key={trip.id} className="flex items-center gap-3 pr-4 py-1.5">
							<Link
								href={`/viaggi/${trip.id}`}
								className="flex-1 min-w-0 min-h-14 pl-5 flex items-center gap-3.5 text-foreground rounded-inner active:opacity-70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
							>
								<PlaneIcon size={22} strokeWidth={1.5} aria-hidden className="shrink-0 text-ao" />
								<span className="flex-1 min-w-0 flex flex-col">
									<span className="truncate text-body font-medium">{trip.name}</span>
									{/* Pari, o in viaggio senza compagnia, non c'è niente da dire. */}
									{trip.balance !== 0 && (
										<span className="truncate text-note text-muted tabular-nums">
											{before}
											<HideableAmount value={formatMoney(Math.abs(trip.balance), { locale, currency, decimals: 2 })} />
											{after}
										</span>
									)}
								</span>
							</Link>
							<Button variant="secondary" size="compact" href={newTripExpenseHref(trip.id)} className="shrink-0 whitespace-nowrap">
								{t.trips.addExpense}
							</Button>
						</div>
					);
				})}
			</StoneGroup>
		</section>
	);
}
