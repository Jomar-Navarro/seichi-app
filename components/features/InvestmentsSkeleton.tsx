import PageHeader from "@/components/UI/PageHeader";

/**
 * Lo scheletro di `/investimenti` (30i, tavola 9): il titolo vero, il chip, il
 * vetro e un gruppo con tre righe vuote, alle misure della pagina; da 1280 anche
 * la colonna degli acquisti. Fermo, come quelli di Conti e Obiettivi (v2 §12).
 *
 * ⚠️ Il Suspense della pagina è chiavato sul conto, quindi ricompare a ogni
 * cambio di conto: una forma che diverge è un salto che si vede spesso.
 *
 * `data-skeleton`: il collaudo lo riconosce da qui (`movimento.spec.ts`).
 */

const BLOCK = "bg-track";

export default function InvestmentsSkeleton({ title, loadingLabel }: { title: string; loadingLabel: string }) {
	return (
		<div data-skeleton="investimenti">
			<div className="flex flex-col lg:flex-row lg:items-center lg:gap-5">
				<PageHeader title={title} backHref="/" backPhoneOnly />
				<div aria-hidden className={`mt-3 mb-1 w-31 h-9 rounded-full ${BLOCK} lg:my-1`} />
			</div>
			{/* Le forme sono un disegno; ai lettori di schermo lo stato si dice. */}
			<p role="status" className="sr-only">
				{loadingLabel}
			</p>
			<div aria-hidden className="mt-5 xl:flex xl:items-start xl:gap-10">
				<div className="xl:flex-1 xl:min-w-0">
					<div className="surface-glass rounded-glass p-5 lg:p-6 flex flex-col">
						<span className={`w-30 h-3.5 my-0.75 rounded-full ${BLOCK}`} />
						<span className={`mt-1.5 w-52 h-11 rounded-inner ${BLOCK}`} />
						<span className={`mt-2.75 mb-0.75 w-48 h-3.5 rounded-full ${BLOCK}`} />
					</div>
					<span className={`block mt-9 mb-4 w-24 h-4 rounded-full ${BLOCK}`} />
					<div className="surface-stone rounded-card overflow-hidden">
						{["w-16", "w-28", "w-32"].map((width, i) => (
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
										<span className={`w-10 h-2.5 rounded-full ${BLOCK}`} />
									</span>
								</div>
							</div>
						))}
					</div>
				</div>
				<div className="hidden xl:block xl:w-100 xl:shrink-0">
					<span className={`block mt-1 mb-4 w-38 h-4 rounded-full ${BLOCK}`} />
					<div className="surface-stone rounded-card overflow-hidden pb-1">
						{[0, 1, 2].map((i) => (
							<div key={i}>
								{i > 0 && <div className="h-px ml-14 bg-line" />}
								<div className="flex items-center gap-3.5 px-5 py-3">
									<span className={`w-5.5 h-5.5 rounded-full shrink-0 ${BLOCK}`} />
									<span className="flex-1 flex flex-col gap-2 py-1">
										<span className={`w-16 h-3.5 rounded-full ${BLOCK}`} />
										<span className={`w-36 h-3 rounded-full ${BLOCK}`} />
									</span>
									<span className={`w-16 h-3.5 rounded-full ${BLOCK}`} />
								</div>
							</div>
						))}
					</div>
				</div>
			</div>
		</div>
	);
}
