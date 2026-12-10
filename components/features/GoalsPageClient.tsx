"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import EmptyGroup from "@/components/UI/EmptyGroup";
import PageHeader from "@/components/UI/PageHeader";
import SectionTitle from "@/components/UI/SectionTitle";
import ShareRow from "@/components/UI/ShareRow";
import { StoneGroup } from "@/components/UI/Surface";
import TextAction from "@/components/UI/TextAction";
import { GOAL_ICON_MAP } from "@/lib/goal-icons";
import { deadlineMonth, goalMoney, reachedOnLabel } from "@/lib/goals";
import { ICON_MAP } from "@/lib/icon-map";
import { fill } from "@/lib/i18n/format";
import { avanzamentoObiettivo, progressoTraguardi } from "@/lib/totals";
import type { GoalWithProgress } from "@/types";
import GoalSheet from "./GoalSheet";
import { useI18n } from "./I18nProvider";

interface GoalsPageClientProps {
	goals: GoalWithProgress[];
	/**
	 * La lista accanto all'obiettivo, da 1280 (`GoalsRail`). Gli id hanno un
	 * prefisso, perché in `/risparmi` la lista della pagina resta nel DOM,
	 * nascosta.
	 */
	rail?: boolean;
	/** Con `rail`: l'obiettivo ha già il suo `h1`, e il titolo della lista scende a `h2`. */
	heading?: "h1" | "h2";
	/** L'obiettivo aperto accanto alla lista: la sua riga ha il fondo della voce attiva. */
	currentId?: string | null;
}

/**
 * `/risparmi` sulla v2 (30h, scheda `docs/design/schede/obiettivi.md`): a che
 * punto è ogni obiettivo.
 *
 * Niente vetro: la cosa più importante è la lista, e un totale in cima direbbe
 * il falso. I versamenti si sommano e non calano mai, quindi un obiettivo già
 * speso conterebbe ancora come denaro messo via. Dove sta il denaro lo dice
 * Conti.
 *
 * Le righe sono `ShareRow` (D23), la riga di «Risparmi» in home, e il tocco
 * apre l'obiettivo (D24). Fino alla 30h erano card con un anello sul telefono e
 * una barra sul computer, e il tocco apriva la modifica.
 */
export default function GoalsPageClient({ goals, rail = false, heading = "h1", currentId = null }: GoalsPageClientProps) {
	const { t } = useI18n();
	const [creating, setCreating] = useState(false);

	const reached = goals.filter((g) => avanzamentoObiettivo(g)?.raggiunto);
	const active = goals.filter((g) => !avanzamentoObiettivo(g)?.raggiunto);
	const progress = progressoTraguardi(goals);
	const reachedTitleId = rail ? "elenco-reached-goals-title" : "reached-goals-title";

	return (
		<div className="flex flex-col flex-1">
			<PageHeader
				title={t.goals.title}
				as={heading}
				action={
					// Senza obiettivi il comando sta nello stato vuoto: sarebbe due volte (v2 §14).
					goals.length > 0 && (
						<TextAction size="body" onClick={() => setCreating(true)} className="gap-1.5 -mr-1 px-1">
							<Plus size={18} strokeWidth={1.75} aria-hidden />
							{t.goals.newTitle}
						</TextAction>
					)
				}
			/>
			{/* Il numero che in home sta sotto «Risparmi», la riga che porta qui. */}
			{progress && <p className="mt-1 text-note text-muted">{fill(t.goals.progress, { pct: progress.percent })}</p>}

			{goals.length === 0 ? (
				<EmptyGroup
					className="mt-6"
					title={t.goals.emptyTitle}
					description={t.goals.emptyDescription}
					actionLabel={t.goals.newTitle}
					onAction={() => setCreating(true)}
				/>
			) : (
				<>
					{active.length > 0 && (
						<StoneGroup className="mt-6">
							{active.map((g) => (
								<GoalRow key={g.id} goal={g} current={g.id === currentId} />
							))}
						</StoneGroup>
					)}
					{reached.length > 0 && (
						<section aria-labelledby={reachedTitleId} className="mt-8">
							<SectionTitle id={reachedTitleId}>{t.goals.reachedSection}</SectionTitle>
							<StoneGroup>
								{reached.map((g) => (
									<GoalRow key={g.id} goal={g} current={g.id === currentId} />
								))}
							</StoneGroup>
						</section>
					)}
				</>
			)}

			{/* Montato solo da aperto: montare è l'azzeramento del modulo (react.md). */}
			{creating && <GoalSheet goal={null} onClose={() => setCreating(false)} />}
		</div>
	);
}

/**
 * Un obiettivo: quanto è stato messo via, la barra e, sotto, la parte del
 * traguardo e la scadenza. Senza un traguardo non c'è una parte, quindi né
 * barra né percentuale; senza scadenza non si scrive niente.
 */
function GoalRow({ goal, current }: { goal: GoalWithProgress; current: boolean }) {
	const { locale, t, currency } = useI18n();
	const progress = avanzamentoObiettivo(goal);
	const Icon = GOAL_ICON_MAP[goal.icon] ?? ICON_MAP[goal.icon];
	const deadline = goal.target_date ? deadlineMonth(goal.target_date, locale) : undefined;

	let caption: string | undefined;
	if (progress?.raggiunto) {
		// Il giorno in cui il traguardo è stato superato, non la scadenza (#121).
		caption = goal.reached_at ? reachedOnLabel(goal.reached_at, t, locale) : undefined;
	} else if (progress) {
		caption = fill(t.goals.ofTarget, {
			pct: progress.percent,
			target: goalMoney(goal.target_amount ?? 0, locale, currency),
		});
	}

	return (
		<ShareRow
			href={`/risparmi/${goal.id}`}
			current={current}
			tone="kin"
			icon={
				Icon ? (
					<Icon size={22} strokeWidth={1.5} />
				) : (
					<span className="w-5.5 h-5.5 flex items-center justify-center">
						<span className="w-2 h-2 rounded-full bg-current" />
					</span>
				)
			}
			title={goal.name}
			amount={goalMoney(goal.saved_amount, locale, currency)}
			share={progress?.ratio ?? null}
			caption={caption ?? (progress ? undefined : deadline)}
			captionEnd={progress && !progress.raggiunto ? deadline : undefined}
		/>
	);
}
