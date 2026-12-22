import PageHeader from "@/components/UI/PageHeader";

/** Lo scheletro di `/viaggi` (#305): il titolo vero e due righe vuote, ferme (v2 §12). */
export default function TripsSkeleton({ title, loadingLabel }: { title: string; loadingLabel: string }) {
	return (
		<div data-skeleton="viaggi" className="flex flex-col">
			<PageHeader title={title} backHref="/conti" backPhoneOnly />
			<p role="status" className="sr-only">
				{loadingLabel}
			</p>
			<div aria-hidden className="mt-6 w-20 h-4 rounded-full bg-track" />
			<div aria-hidden className="mt-4 surface-stone rounded-card overflow-hidden">
				{["w-32", "w-24"].map((width, i) => (
					<div key={width}>
						{i > 0 && <div className="h-px ml-14 bg-line" />}
						<div className="flex items-center gap-3.5 px-5 py-3">
							<span className="w-5.5 h-5.5 rounded-full shrink-0 bg-track" />
							<span className="flex-1 flex flex-col gap-2 py-1">
								<span className={`h-3.5 rounded-full bg-track ${width}`} />
								<span className="w-24 h-3 rounded-full bg-track" />
							</span>
							<span className="w-16 h-3.5 rounded-full bg-track" />
						</div>
					</div>
				))}
			</div>
		</div>
	);
}
