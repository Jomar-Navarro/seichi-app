"use client";

import { HeroAmount } from "@/components/UI/HeroFigure";
import PageHeader from "@/components/UI/PageHeader";
import { GlassCard } from "@/components/UI/Surface";
import { useI18n } from "./I18nProvider";

/** Lo scheletro di un viaggio (#305): testata, vetro e lista alle misure di `TripDetailClient`. */
export default function TripDetailSkeleton() {
	const { t } = useI18n();
	return (
		<>
			<p role="status" data-skeleton="viaggio" className="sr-only">
				{t.common.loading}
			</p>
			<PageHeader title={" "} wrap backHref="/viaggi" />
			<div aria-hidden className="mt-1 h-5 flex items-center">
				<span className="w-44 h-3.5 rounded-full bg-track" />
			</div>
			<div className="mt-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-8">
				<GlassCard>
					<div aria-hidden>
						<span className="block w-28 h-3.5 my-1 rounded-full bg-track" />
						<div className="relative mt-1.5">
							{/* Una cifra vera ma invisibile dà la stessa altezza di riga. */}
							<HeroAmount amount={0} className="invisible" />
							<span className="absolute left-0 top-1/2 -translate-y-1/2 w-52 h-10 rounded-inner bg-track" />
						</div>
					</div>
				</GlassCard>
				<div aria-hidden className="mt-8 lg:mt-10 h-64 surface-stone rounded-card" />
			</div>
		</>
	);
}
