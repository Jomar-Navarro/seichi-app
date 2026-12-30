"use client";

import { useI18n } from "./I18nProvider";
import { usePlanTime } from "./usePlanTime";

/** Che cosa è l'effettivo, e su quali conti: finisce la frase sotto il titolo. */
export default function PlanScope({ month, serverMonth }: { month: string; serverMonth: string }) {
	const { t } = useI18n();
	const time = usePlanTime(month, serverMonth);
	if (time === "future") return null;
	return <> {time === "past" ? t.plan.scopePast : t.plan.scopeNow}</>;
}
