import PageHeader from "@/components/UI/PageHeader";

/**
 * Lo scheletro di `/risparmi` (30h, tavola 14): il titolo vero e un gruppo con
 * tre righe vuote, barra compresa, alle misure di `ShareRow`. Fermo, come
 * quello di Conti (v2 §12).
 *
 * Il comando «Nuovo obiettivo» arriva con la pagina: visibile e ancora muto
 * sarebbe un tocco perso.
 */

const BLOCK = "bg-track";

export default function GoalsSkeleton({ title, loadingLabel }: { title: string; loadingLabel: string }) {
	return (
		<div data-skeleton="obiettivi" className="flex flex-col">
			<PageHeader title={title} />
			{/* Le forme sono un disegno; ai lettori di schermo lo stato si dice. */}
			<p role="status" className="sr-only">
				{loadingLabel}
			</p>
			<div aria-hidden className={`mt-2 w-28 h-3.5 rounded-full ${BLOCK}`} />
			<div aria-hidden className="mt-6 surface-stone rounded-card overflow-hidden">
				{["w-36", "w-28", "w-24"].map((width, i) => (
					<div key={width}>
						{i > 0 && <div className="h-px ml-14 bg-line" />}
						<div className="flex items-center gap-3.5 px-5 py-4">
							<span className={`w-5.5 h-5.5 rounded-full shrink-0 ${BLOCK}`} />
							<span className="flex-1 flex flex-col gap-2.5 py-1">
								<span className="flex justify-between gap-2">
									<span className={`h-3.5 rounded-full ${BLOCK} ${width}`} />
									<span className={`w-16 h-3.5 rounded-full ${BLOCK}`} />
								</span>
								<span className={`h-1 rounded-full ${BLOCK}`} />
								<span className={`w-20 h-2.5 rounded-full ${BLOCK}`} />
							</span>
						</div>
					</div>
				))}
			</div>
		</div>
	);
}
