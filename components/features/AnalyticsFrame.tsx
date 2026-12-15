"use client";

import { useOptimistic, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Chip, { ChipRow } from "@/components/UI/Chip";
import ChipPebble from "@/components/UI/ChipPebble";
import PageHeader from "@/components/UI/PageHeader";
import TextAction from "@/components/UI/TextAction";
import { ANALYTICS_PERIODS, type AnalyticsPeriod } from "@/lib/analytics";
import { AccountNavigation } from "./AccountSelector";
import { useI18n } from "./I18nProvider";

/**
 * Ciò che in Analisi non aspetta i dati (30j): il titolo, «Report», e il periodo,
 * che è il gesto principale della pagina. Resta a schermo durante lo scheletro e
 * anche quando la lettura fallisce.
 *
 * ⚠️ Cambiando periodo il chip nuovo è attivo SUBITO (`useOptimistic`), e i
 * numeri di prima restano, attenuati, finché non arrivano i nuovi
 * (`useTransition`). Prima il chip si accendeva solo a pagina arrivata, e il
 * tocco sembrava perso. Perché funzioni, il `Suspense` del contenuto non ha il
 * periodo nella `key`: con quella, a ogni tocco tornerebbe lo scheletro.
 *
 * ⚠️ Il conto e il periodo stanno in una scelta sola, e l'indirizzo si scrive
 * solo qui (`AccountNavigation`). Scelti uno subito dopo l'altro, prima che la
 * pagina arrivi, ognuno riscriveva il valore vecchio dell'altro.
 *
 * @param accountChip il selettore del conto, dal server: aspetta i conti.
 */
export default function AnalyticsFrame({
	period,
	accountId,
	accountChip,
	children,
}: {
	period: AnalyticsPeriod;
	accountId: string | null;
	accountChip: ReactNode;
	children: ReactNode;
}) {
	const { t } = useI18n();
	const router = useRouter();
	const [pending, startTransition] = useTransition();
	const [chosen, setChosen] = useOptimistic({ period, accountId });

	/*
	 * Il conto è scritto anche quando sono tutti (`conto=` vuoto): è
	 * un'istruzione e batte il cookie, così cambiare periodo non può cambiare
	 * anche il conto, se un'altra scheda ne ha scelto uno nel frattempo.
	 */
	const query = (c: typeof chosen) => `periodo=${c.period}&conto=${c.accountId ?? ""}`;

	function choose(next: Partial<typeof chosen>) {
		const choice = { ...chosen, ...next };
		if (query(choice) === query(chosen)) return;
		startTransition(() => {
			setChosen(choice);
			const url = `/analisi?${query(choice)}`;
			// `replace` sul periodo: i periodi non sono pagine, e Indietro esce da
			// Analisi. Il conto è un passo indietro, come in home e in Investimenti.
			if (choice.accountId === chosen.accountId) router.replace(url, { scroll: false });
			else router.push(url);
		});
	}

	return (
		<>
			{/* Di secondo livello sul telefono, dove si arriva dalla home (D11); dal
			    computer sta nella barra laterale, e la freccia non c'è. */}
			<PageHeader
				title={t.analytics.title}
				backHref="/"
				backPhoneOnly
				action={
					<TextAction href={`/analisi/report?${query(chosen)}`} size="body" className="shrink-0">
						{t.analytics.report.title}
					</TextAction>
				}
			/>

			<div className="mt-2 flex flex-col items-start gap-1 lg:flex-row lg:items-center lg:gap-6">
				<AccountNavigation value={(id) => choose({ accountId: id })}>{accountChip}</AccountNavigation>
				{/* `max-w-full`: su uno schermo da 320 i quattro chip scorrono invece di allargare la pagina. */}
				{/* `relative`: il fondo scelto scivola dentro la riga (`ChipPebble`, 29e), e
				    scorre con lei. Le scritte stanno sopra di lui. */}
				<ChipRow role="radiogroup" aria-label={t.transactions.filterNames.period} className="max-w-full relative">
					<ChipPebble index={ANALYTICS_PERIODS.indexOf(chosen.period)} />
					{ANALYTICS_PERIODS.map((id) => (
						<Chip
							key={id}
							role="radio"
							aria-checked={id === chosen.period}
							selected={id === chosen.period}
							onClick={() => choose({ period: id })}
						>
							<span className="relative">{t.analytics.tabs[id]}</span>
						</Chip>
					))}
				</ChipRow>
			</div>

			<div
				aria-busy={pending}
				// È una dissolvenza, non uno spostamento: resta anche col movimento ridotto.
				className={`mt-5 transition-opacity duration-200 ${pending ? "opacity-50" : ""}`}
			>
				{children}
			</div>
		</>
	);
}
