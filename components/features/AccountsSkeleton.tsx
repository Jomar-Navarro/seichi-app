import PageHeader from "@/components/UI/PageHeader";

/**
 * Lo scheletro di `/conti` (30e, tavola 13): il titolo vero, il vetro con un
 * blocco al posto della cifra e il gruppo con tre righe vuote, alle misure della
 * pagina, come lo scheletro della home: fermo, senza respiro (v2 §12).
 *
 * Il titolo è vero perché non dipende da niente che si legge. Il comando «Nuovo
 * conto» arriva con la pagina: un comando visibile e ancora muto sarebbe un
 * tocco perso.
 */

const BLOCK = "bg-track";

export default function AccountsSkeleton({ title, loadingLabel }: { title: string; loadingLabel: string }) {
	return (
		<div data-skeleton="conti" className="flex flex-col">
			<PageHeader title={title} />
			{/* Le forme sono un disegno; ai lettori di schermo lo stato si dice. */}
			<p role="status" className="sr-only">
				{loadingLabel}
			</p>
			<div aria-hidden className="mt-6 surface-glass rounded-glass p-5 lg:p-6 flex flex-col gap-3">
				<span className={`w-38 h-3.5 rounded-full ${BLOCK}`} />
				<span className={`w-52 h-10 rounded-inner ${BLOCK}`} />
			</div>
			<div aria-hidden className="mt-6 surface-stone rounded-card overflow-hidden">
				{[32, 20, 36].map((w, i) => (
					<div key={i}>
						{i > 0 && <div className="h-px ml-14 bg-line" />}
						<div className="flex items-center gap-3.5 px-5 py-3">
							<span className={`w-5.5 h-5.5 rounded-full shrink-0 ${BLOCK}`} />
							<span className="flex-1 py-1">
								{/* Larghezze diverse, scritte per intero: lo scanner legge il testo. */}
								<span className={`block h-3.5 rounded-full ${BLOCK} ${w === 32 ? "w-32" : w === 20 ? "w-20" : "w-36"}`} />
							</span>
							<span className={`w-20 h-3.5 rounded-full ${BLOCK}`} />
						</div>
					</div>
				))}
			</div>
		</div>
	);
}
