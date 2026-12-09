import { getRecurringRules } from "../../action";
import { SETTINGS_SUBPAGE } from "../layout-classes";
import RecurringManager from "@/components/features/RecurringManager";
import PageHeader from "@/components/UI/legacy/PageHeader";
import LoadError from "@/components/UI/LoadError";
import JobHealthNotice from "@/components/features/JobHealthNotice";
import { getI18n } from "@/lib/i18n/server";
import { getDailyJobHealth } from "@/lib/jobs";
import { RULE_PARAM } from "@/lib/recurring";
import type { RecurringRule } from "@/types";

export default async function RicorrentiPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	// ⚠️ L'avviso sta QUI e non in home, ed è una scelta: questa è la pagina i cui
	// dati sono sbagliati quando il job è fermo — le regole mostrano date passate
	// che non hanno generato nulla. Metterlo in home sarebbe costato una richiesta
	// REST a ogni vista della dashboard, pagata sempre, anche a job sano.
	const [result, jobHealth] = await Promise.all([
		getRecurringRules(),
		getDailyJobHealth(),
	]);
	const { t } = await getI18n();
	// #222 — `?regola=<id>` arriva da «Modifica la ricorrenza» nel pannello di un
	// movimento generato. Si passa così com'è: lo valida `ruleFromParam()`
	// contro le regole appena lette, che sono solo quelle dell'utente.
	const openRuleParam = (await searchParams)[RULE_PARAM];

	return (
		<div className={SETTINGS_SUBPAGE}>
			{/* Come per /impostazioni/categorie: intestazione ricopiata a mano,
			    ora sul componente condiviso. */}
			<PageHeader title={t.settings.recurringTitle} backHref="/impostazioni" backHiddenOnSplit />

			{jobHealth?.stale && <JobHealthNotice health={jobHealth} />}

			{/* Come per le categorie (#124): zero regole è un invito a crearne. */}
			{"error" in result ? (
				<LoadError message={t.recurring.loadError} />
			) : (
				<RecurringManager
					rules={(result.data as RecurringRule[]) ?? []}
					openRuleParam={openRuleParam}
				/>
			)}
		</div>
	);
}
