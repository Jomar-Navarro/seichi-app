/** Il posto della card e dei due elenchi, mentre il piano si legge. */
export default function PlanSkeleton({ label }: { label: string }) {
	return (
		<div role="status" aria-label={label} className="mt-6 flex flex-col gap-8">
			<div className="h-36 rounded-glass surface-stone animate-pulse motion-reduce:animate-none" />
			<div className="h-48 rounded-card surface-stone animate-pulse motion-reduce:animate-none" />
		</div>
	);
}
