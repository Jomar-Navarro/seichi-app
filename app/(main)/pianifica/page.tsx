import { Suspense } from "react";
import PlanMonthNav, { PlanCurrentMonth } from "@/components/features/PlanMonthNav";
import PlanPageClient from "@/components/features/PlanPageClient";
import PlanScope from "@/components/features/PlanScope";
import PlanSkeleton from "@/components/features/PlanSkeleton";
import LoadError from "@/components/UI/LoadError";
import PageHeader from "@/components/UI/PageHeader";
import { getDictionary } from "@/lib/i18n/server";
import { planMonth } from "@/lib/plan";
import { loadMonthPlan } from "./plan-data";

/**
 * `/pianifica` (#146): il piano di un mese, nella forma dell'elenco col pannello.
 *
 * Il mese sta nell'indirizzo. Senza, lo dice il client, perché il server è in UTC: qui solo
 * intestazione e scheletro, o per un istante si vedrebbe il mese sbagliato.
 * Cambiando mese l'intestazione resta, aspetta solo ciò che si legge.
 */
export default async function PianificaPage({ searchParams }: { searchParams: Promise<{ mese?: string | string[] }> }) {
	const [{ mese }, t] = await Promise.all([searchParams, getDictionary()]);
	const month = planMonth(mese);

	return (
		<div className="flex flex-col min-h-dvh px-5 pt-8 pb-36 lg:px-10 lg:pt-9 lg:pb-12 lg:max-w-360 lg:mx-auto lg:w-full">
			<PageHeader
				title={t.plan.title}
				backHref="/"
				backPhoneOnly
				action={month ? <PlanMonthNav month={month} variant="header" /> : undefined}
			/>
			<p className="mt-1 text-note text-muted">
				{t.plan.rehearsal}
				{month && (
					<Suspense key={month} fallback={null}>
						<Scope month={month} />
					</Suspense>
				)}
			</p>
			{month ? (
				<>
					<PlanMonthNav month={month} variant="pill" />
					<Suspense key={month} fallback={<PlanSkeleton label={t.common.loading} />}>
						<PlanContent month={month} />
					</Suspense>
				</>
			) : (
				<>
					<PlanCurrentMonth />
					<PlanSkeleton label={t.common.loading} />
				</>
			)}
		</div>
	);
}

/** Solo dove l'effettivo si vede: con un piano, e se i movimenti si sono letti. */
async function Scope({ month }: { month: string }) {
	const result = await loadMonthPlan(month);
	if ("error" in result || result.data.actuals === null || result.data.rows.length === 0) return null;
	return <PlanScope month={month} serverMonth={result.data.serverMonth} />;
}

async function PlanContent({ month }: { month: string }) {
	const [result, t] = await Promise.all([loadMonthPlan(month), getDictionary()]);
	// Una lettura fallita non è un mese senza piano.
	if ("error" in result) return <LoadError variant="group" message={t.plan.loadError} className="mt-6" />;

	return <PlanPageClient month={month} {...result.data} />;
}
