import type { AnalyticsPeriod } from "@/lib/analytics";

/**
 * Lo scheletro di `/analisi` (30j, tavola 12): il vetro, il riquadro del grafico
 * vuoto e tre righe, alle misure della pagina; da 1280 le righe passano a
 * destra. Il titolo e i chip ci sono già, veri (`AnalyticsFrame`). Fermo, come
 * gli altri (v2 §12).
 *
 * Ricompare cambiando conto, non cambiando periodo.
 *
 * @param period da lui dipende il confronto sotto la cifra: di mese e anno la
 *   frase è lunga, e dove il vetro è stretto prende due righe; «tutto» non ne ha.
 *
 * `data-skeleton`: il collaudo lo riconosce da qui (`movimento.spec.ts`).
 */

const BLOCK = "bg-track";

/** Il posto del selettore del conto finché non arrivano i conti. */
export function AccountChipSkeleton() {
	return <div aria-hidden className={`w-30 h-9 my-1 rounded-full ${BLOCK}`} />;
}

export default function AnalyticsSkeleton({ loadingLabel, period }: { loadingLabel: string; period: AnalyticsPeriod }) {
	const longComparison = period === "mese" || period === "anno";
	return (
		<div data-skeleton="analisi">
			{/* Le forme sono un disegno; ai lettori di schermo lo stato si dice. */}
			<p role="status" className="sr-only">
				{loadingLabel}
			</p>
			<div aria-hidden className="xl:flex xl:items-start xl:gap-10">
				<div className="@container xl:flex-1 xl:min-w-0">
					<div className="surface-glass rounded-glass p-5 pb-6 lg:px-8 lg:py-7 lg:@min-[640px]:grid lg:@min-[640px]:grid-cols-[minmax(0,1fr)_1px_minmax(0,1.1fr)] lg:@min-[640px]:gap-8">
						<div className="flex flex-col">
							<span className={`w-40 h-3.5 my-0.75 rounded-full ${BLOCK}`} />
							<span className={`mt-1 w-56 max-w-full h-11 rounded-inner ${BLOCK}`} />
							{period !== "tutto" && <span className={`mt-2.75 mb-0.75 w-50 max-w-full h-3.5 rounded-full ${BLOCK}`} />}
							{longComparison && (
								<span className={`my-0.75 w-40 h-3.5 rounded-full sm:hidden lg:@min-[640px]:block ${BLOCK}`} />
							)}
						</div>
						<div className="hidden lg:@min-[640px]:block bg-line" />
						<div className="mt-5 grid grid-cols-3 gap-2 min-h-11 lg:gap-3 lg:@min-[640px]:mt-0 lg:@min-[640px]:self-center">
							{[0, 1, 2].map((i) => (
								<span key={i} className="flex flex-col gap-2 pt-0.5">
									<span className={`w-15 max-w-full h-3 rounded-full ${BLOCK}`} />
									<span className={`w-20 max-w-full h-3.5 rounded-full ${BLOCK}`} />
								</span>
							))}
						</div>
					</div>
					<span className={`block mt-9 mb-4 w-38 h-4 rounded-full ${BLOCK}`} />
					<div className="surface-stone rounded-card p-5">
						<div className="flex flex-col gap-2.5 py-1 lg:flex-row lg:justify-between lg:py-0.75">
							<span className={`w-22 h-3.5 rounded-full ${BLOCK}`} />
							<span className={`w-62 max-w-full h-3.5 rounded-full ${BLOCK}`} />
						</div>
						<div className="mt-5 h-55 xl:h-[max(320px,calc(45dvh/var(--app-zoom,1)))]" />
					</div>
				</div>
				<div className="mt-8 xl:mt-0 xl:w-100 xl:shrink-0">
					<span className={`block mt-1 mb-4 w-42 h-4 rounded-full ${BLOCK}`} />
					<div className="surface-stone rounded-card overflow-hidden">
						{["w-26", "w-23", "w-20"].map((width, i) => (
							<div key={width}>
								{i > 0 && <div className="h-px ml-14 bg-line" />}
								<div className="flex items-center gap-3.5 px-5 py-4">
									<span className={`w-5.5 h-5.5 rounded-full shrink-0 ${BLOCK}`} />
									<span className="flex-1 flex flex-col gap-2.5 py-0.75">
										<span className="flex justify-between gap-2">
											<span className={`h-3.5 rounded-full ${BLOCK} ${width}`} />
											<span className={`w-16 h-3.5 rounded-full ${BLOCK}`} />
										</span>
										<span className={`h-1 rounded-full ${BLOCK}`} />
										<span className={`w-8 h-2.5 rounded-full ${BLOCK}`} />
									</span>
								</div>
							</div>
						))}
					</div>
					{/* Il calendario del mese (#168): la riga letta, e cinque settimane. */}
					{period === "mese" && (
						<>
							<span className={`block mt-9 mb-4 w-48 h-4 rounded-full ${BLOCK}`} />
							<div className="surface-stone rounded-card px-4 py-5">
								<div className="flex justify-between px-1 py-1.25">
									<span className={`w-36 h-3.5 rounded-full ${BLOCK}`} />
									<span className={`w-16 h-3.5 rounded-full ${BLOCK}`} />
								</div>
								<div className="mt-10 mb-7 h-59" />
							</div>
						</>
					)}
				</div>
			</div>
		</div>
	);
}
