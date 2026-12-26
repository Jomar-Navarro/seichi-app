"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useI18n } from "./I18nProvider";
import { todayLocalISO } from "@/lib/dates";
import { capitalize, formatDate } from "@/lib/i18n/format";
import { shiftMonth } from "@/lib/plan";

/** L'indirizzo senza mese prende quello di oggi secondo il client. */
export function PlanCurrentMonth() {
	const router = useRouter();
	useEffect(() => {
		router.replace(`/pianifica?mese=${todayLocalISO().slice(0, 7)}`, { scroll: false });
	}, [router]);
	return null;
}

const ARROW =
	"w-11 h-11 shrink-0 flex items-center justify-center rounded-full text-foreground press-small active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground";

/** «‹ Novembre 2026 ›»: nell'intestazione dal computer, in una pastiglia di pietra sul telefono. */
export default function PlanMonthNav({ month, variant }: { month: string; variant: "header" | "pill" }) {
	const { t, locale } = useI18n();
	const label = capitalize(formatDate(`${month}-01`, locale, { month: "long", year: "numeric" }));
	const wrapper =
		variant === "header"
			? "hidden lg:flex items-center gap-1 -mr-3"
			: "mt-4 flex lg:hidden items-center justify-between rounded-full surface-stone";

	return (
		<div className={wrapper}>
			<Link href={`/pianifica?mese=${shiftMonth(month, -1)}`} replace scroll={false} aria-label={t.plan.previousMonth} className={ARROW}>
				<ChevronLeft aria-hidden size={20} strokeWidth={1.75} />
			</Link>
			<span className="text-body font-medium text-center tabular-nums whitespace-nowrap">{label}</span>
			<Link href={`/pianifica?mese=${shiftMonth(month, 1)}`} replace scroll={false} aria-label={t.plan.nextMonth} className={ARROW}>
				<ChevronRight aria-hidden size={20} strokeWidth={1.75} />
			</Link>
		</div>
	);
}
