import PlanSkeleton from "@/components/features/PlanSkeleton";
import { getDictionary } from "@/lib/i18n/server";

/** Arrivando da un'altra pagina: il titolo e i posti di ciò che si legge. */
export default async function Loading() {
	const t = await getDictionary();
	return (
		<div className="flex flex-col min-h-dvh px-5 pt-8 pb-36 lg:px-10 lg:pt-9 lg:pb-12 lg:max-w-360 lg:mx-auto lg:w-full">
			<h1 className="min-h-11 flex items-center text-title">{t.plan.title}</h1>
			<PlanSkeleton label={t.common.loading} />
		</div>
	);
}
