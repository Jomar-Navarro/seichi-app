"use client";

import { Fragment, useState } from "react";
import { Check } from "lucide-react";
import Button from "@/components/UI/Button";
import TextAction from "@/components/UI/TextAction";
import { useI18n } from "@/components/features/I18nProvider";
import { useUIStore } from "@/store/useUIStore";
import { fill } from "@/lib/i18n/format";
import {
	FIRST_STEP_KEYS,
	firstStepsDoneCount,
	nextFirstStep,
	type FirstStepKey,
	type FirstStepsState,
} from "@/lib/first-steps";
import { dismissFirstSteps } from "@/app/(main)/first-steps-actions";
import { logClientError } from "@/lib/client-errors";
import { ONBOARDING_CATEGORIES } from "@/lib/onboarding";

/**
 * Dove si fa ogni voce. La transazione non ha un indirizzo: apre il modale del
 * movimento, come il +. Il budget globale si imposta in Impostazioni, nella
 * sezione inline `GlobalBudgetSection` (anche sul telefono, non in una
 * sottopagina): l'ancora `#budget` porta lì invece che in cima alla pagina.
 */
const HREF: Record<Exclude<FirstStepKey, "transaction">, string> = {
	balance: "/conti",
	budget: "/impostazioni#budget",
	goal: "/risparmi",
};

/**
 * La card «Primi passi» in home (#163): le quattro voci come quattro segni, e
 * per intero UNA voce sola — la prossima — con il perché e il bottone che la
 * fa. Ogni segno è un bottone che mostra la sua voce: l'ordine è un consiglio,
 * non un obbligo.
 *
 * Dalla 30b è un gruppo di pietra piatta (D12), i segni sono cerchi allineati
 * su una riga e non più pietre sfalsate, e il comando è un bottone
 * SECONDARIO: il principale della schermata è il «+» (v2 §8).
 *
 * Le voci si spuntano da sole dai dati (`first_steps()`); qui arriva solo la
 * fotografia. Dopo un salvataggio la home si rilegge da sé
 * (`DashboardRefresher`), e con lei la card.
 *
 * Chi ha lasciato l'onboarding prima delle categorie trova per primo l'invito a
 * finirlo (#294), al posto della voce: senza categorie i passi si fanno a metà.
 * Le voci restano toccabili, e l'invito sparisce con la prima categoria.
 *
 * Un DOM solo per i due breakpoint: sul telefono i segni in riga senza testo
 * (il nome sta nell'`aria-label`), da `lg:` in colonna con i nomi a fianco e la
 * voce aperta a destra.
 */
export default function FirstStepsCard({ state }: { state: FirstStepsState }) {
	const { t } = useI18n();
	const openTransactionModal = useUIStore((s) => s.openTransactionModal);
	const next = nextFirstStep(state);
	// `null` = il pannello «completati»: è la vista iniziale solo a voci tutte fatte.
	// `categories` = l'invito a finire l'onboarding, che viene prima di ogni voce.
	const [selected, setSelected] = useState<FirstStepKey | "categories" | null>(
		state.needsCategories ? "categories" : next,
	);
	// La card sparisce subito al tocco; se la chiusura fallisce torna, e lo dice.
	const [hidden, setHidden] = useState(false);
	const [error, setError] = useState<string | null>(null);

	if (hidden) return null;

	const copy = t.firstSteps;
	const resume = t.onboarding.category;
	const finished = next === null;

	async function dismiss() {
		setError(null);
		setHidden(true);
		try {
			const result = await dismissFirstSteps();
			if ("error" in result) {
				setHidden(false);
				setError(result.error);
			}
		} catch (e) {
			logClientError("[primi passi] chiusura:", e);
			setHidden(false);
			setError(t.common.genericError);
		}
	}

	return (
		<section
			aria-labelledby="first-steps-title"
			className="surface-stone rounded-card flex flex-col gap-4 p-5 lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-x-10 lg:gap-y-4 lg:p-6"
		>
			<div className="flex items-baseline gap-3 lg:col-span-2">
				<h2 id="first-steps-title" className="text-section">
					{copy.title}
				</h2>
				<p className="text-note text-muted tabular-nums">
					{fill(copy.progress, { done: firstStepsDoneCount(state), total: FIRST_STEP_KEYS.length })}
				</p>
			</div>

			{error && (
				<p role="alert" className="text-note text-aka-ink lg:col-span-2">
					{error}
				</p>
			)}

			{/*
				I quattro segni: fatto è un cerchio pieno midori con la spunta (il
				colore dice «fatto», non un tipo: è la stessa scelta della v2 per un
				requisito soddisfatto); quello che si guarda ha l'anello
				dell'inchiostro principale; gli altri un anello sottile. Sul telefono
				una linea li unisce, da `lg:` stanno in colonna con il nome.
			*/}
			<ul aria-label={copy.stepsLabel} className="flex items-center lg:flex-col lg:items-stretch">
				{FIRST_STEP_KEYS.map((key, i) => {
					const done = state.done[key];
					const isSelected = selected === key;
					const label = copy.steps[key].label;
					const aria = done ? copy.stepAriaDone : key === next ? copy.stepAriaNext : copy.stepAria;
					return (
						<Fragment key={key}>
							{i > 0 && <li aria-hidden className="flex-1 h-px bg-line lg:hidden" />}
							<li>
								<button
									type="button"
									onClick={() => setSelected(key)}
									aria-pressed={isSelected}
									aria-label={fill(aria, { n: i + 1, label })}
									className="flex items-center justify-center w-11 h-11 -m-2 rounded-full cursor-pointer focus-visible:outline-2 focus-visible:outline-foreground lg:m-0 lg:w-full lg:justify-start lg:gap-3 lg:rounded-inner lg:text-left"
								>
									<span
										aria-hidden="true"
										className={`w-7 h-7 shrink-0 rounded-full flex items-center justify-center ${
											done
												? "bg-midori text-on-accent"
												: isSelected
													? "shadow-[inset_0_0_0_2px_var(--text-primary)]"
													: "shadow-[inset_0_0_0_1px_var(--line-strong)]"
										} ${done && isSelected ? "outline-2 outline-offset-2 outline-foreground" : ""}`}
									>
										{done && <Check size={16} strokeWidth={2} />}
									</span>
									<span
										aria-hidden="true"
										className={`hidden lg:inline text-note ${
											isSelected ? "font-medium text-foreground" : "text-muted"
										}`}
									>
										{label}
									</span>
								</button>
							</li>
						</Fragment>
					);
				})}
			</ul>

			{/* `aria-live`: toccando un segno cambia il testo qui, e lo screen reader lo legge. */}
			<div aria-live="polite" className="flex flex-col gap-4 lg:pl-10 lg:shadow-[inset_1px_0_0_var(--line)]">
				{selected === "categories" ? (
					<>
						<div className="flex flex-col gap-1">
							<h3 className="text-section">{resume.resumeTitle}</h3>
							<p className="text-note text-muted">{resume.resumeText}</p>
						</div>
						<div className="flex flex-wrap items-center gap-x-4">
							<Button variant="secondary" size="compact" href={ONBOARDING_CATEGORIES}>
								{resume.resumeAction}
							</Button>
							<TextAction onClick={dismiss}>{copy.dismiss}</TextAction>
						</div>
					</>
				) : selected === null ? (
					<>
						<div className="flex flex-col gap-1">
							<h3 className="text-section">{copy.finishedTitle}</h3>
							<p className="text-note text-muted">{copy.finishedText}</p>
						</div>
						<div className="flex">
							<Button variant="secondary" size="compact" onClick={dismiss}>
								{copy.close}
							</Button>
						</div>
					</>
				) : (
					<>
						<div className="flex flex-col gap-1">
							{state.done[selected] && (
								<p className="flex items-center gap-1.5 text-caption text-midori-ink">
									<Check size={14} strokeWidth={2} aria-hidden="true" />
									{copy.done}
								</p>
							)}
							<h3 className="text-section">{copy.steps[selected].label}</h3>
							<p className="text-note text-muted">{copy.steps[selected].why}</p>
						</div>
						{/*
							Il comando della voce, poi le azioni di testo. «Ho capito» sta qui
							come nel canvas; l'import resta accanto al primo movimento, che è
							un'altra strada per la stessa voce (`flex-wrap`: tre comandi su
							un telefono stretto vanno a capo invece di stringersi).
						*/}
						<div className="flex flex-wrap items-center gap-x-4">
							{selected === "transaction" ? (
								<Button variant="secondary" size="compact" onClick={() => openTransactionModal()}>
									{copy.steps.transaction.action}
								</Button>
							) : (
								<Button variant="secondary" size="compact" href={HREF[selected]}>
									{copy.steps[selected].action}
								</Button>
							)}
							{selected === "transaction" && !state.hasImport && (
								<TextAction href="/impostazioni/importa">{copy.importLink}</TextAction>
							)}
							<TextAction onClick={dismiss}>{finished ? copy.close : copy.dismiss}</TextAction>
						</div>
					</>
				)}
			</div>
		</section>
	);
}
