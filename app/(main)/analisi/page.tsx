import { Suspense } from "react";
import { redirect } from "next/navigation";
import AccountSelector from "@/components/features/AccountSelector";
import AnalyticsFrame from "@/components/features/AnalyticsFrame";
import AnalyticsHero from "@/components/features/AnalyticsHero";
import AnalyticsSkeleton, { AccountChipSkeleton } from "@/components/features/AnalyticsSkeleton";
import FixedOutflowsLink from "@/components/features/FixedOutflowsLink";
import FlowColumns from "@/components/features/FlowColumns";
import SpendingByCategory from "@/components/features/SpendingByCategory";
import SpendingCalendar from "@/components/features/SpendingCalendar";
import ViewedAccount from "@/components/features/ViewedAccount";
import LoadError from "@/components/UI/LoadError";
import SectionTitle from "@/components/UI/SectionTitle";
import { getSelectedAccount } from "@/lib/accounts-server";
import { isAnalyticsPeriod, type AnalyticsPeriod } from "@/lib/analytics";
import { logServerError } from "@/lib/errors";
import { getDictionary } from "@/lib/i18n/server";
import { getAnalyticsData } from "../action";
import { getAccounts } from "../conti/actions";

/**
 * `/analisi` sulla v2 (30j, scheda `docs/design/schede/analisi.md`): come va
 * rispetto a prima, com'è andata nel tempo, e dove vanno le spese.
 *
 * ⚠️ La pagina eredita il conto dal cookie, come la home (`getSelectedAccount`),
 * e può farlo perché lo dichiara: il chip porta il nome del conto ed è il
 * comando per cambiarlo.
 */
export default async function AnalyticsPage({
	searchParams,
}: {
	searchParams: Promise<{ periodo?: string; conto?: string }>;
}) {
	const { periodo, conto } = await searchParams;
	// Un periodo che non è nell'elenco è il mese: il chip acceso e i numeri devono dire lo stesso.
	const period = isAnalyticsPeriod(periodo) ? periodo : "mese";
	const [{ id: accountId }, t] = await Promise.all([getSelectedAccount(conto), getDictionary()]);

	// Una lettura sola per i due che la aspettano: il chip del conto e il contenuto.
	const accounts = getAccounts();

	return (
		/*
		 * Il contenitore delle pagine (`stili.md`): fino a 1440 con i margini (#261,
		 * D22). Il `pb-36` del telefono è per la barra in basso, che da `lg:` non
		 * c'è più.
		 */
		<div className="flex flex-col min-h-dvh px-5 pt-8 pb-36 lg:px-10 lg:pt-9 lg:pb-12 lg:max-w-360 lg:mx-auto lg:w-full">
			{/*
				⚠️ Fuori dal Suspense (#217): dentro, per tutto lo scheletro il «+»
				proporrebbe il primo conto attivo. Qui il conto non è ancora
				validato, e va bene: il form lo propone solo se è fra i conti
				dell'utente, come per la home.
			*/}
			<ViewedAccount id={accountId} />
			<AnalyticsFrame
				period={period}
				accountId={accountId}
				accountChip={
					<Suspense fallback={<AccountChipSkeleton />}>
						<AccountChip accountId={accountId} accounts={accounts} />
					</Suspense>
				}
			>
				{/*
					⚠️ La `key` è il conto e NON il periodo. Cambiando conto torna lo
					scheletro, o si vedrebbero i numeri del conto di prima sotto il nome
					del nuovo; cambiando periodo quelli di prima restano, attenuati, e la
					pagina non salta (`AnalyticsFrame`).
				*/}
				<Suspense key={accountId ?? "all"} fallback={<AnalyticsSkeleton loadingLabel={t.common.loading} period={period} />}>
					<AnalyticsContent period={period} accountId={accountId} accounts={accounts} />
				</Suspense>
			</AnalyticsFrame>
		</div>
	);
}

type AccountsPromise = ReturnType<typeof getAccounts>;

interface ContentProps {
	period: AnalyticsPeriod;
	accountId: string | null;
	accounts: AccountsPromise;
}

async function AccountChip({ accountId, accounts }: Omit<ContentProps, "period">) {
	const result = await accounts;
	/*
	 * ⚠️ I conti DEGRADANO, non bloccano: un errore qui non deve far sparire i
	 * grafici. Il selettore semplicemente non compare, come in home.
	 */
	if ("error" in result) {
		logServerError("[analisi] getAccounts:", result.error);
		return null;
	}
	if (result.data.length === 0) return null;
	return (
		<AccountSelector
			accounts={result.data}
			selectedId={accountId}
			// L'indirizzo lo scrive `AnalyticsFrame`, col periodo scelto.
			basePath="/analisi"
		/>
	);
}

async function AnalyticsContent({ period, accountId, accounts }: ContentProps) {
	const [analytics, accountsResult, t] = await Promise.all([
		getAnalyticsData(period, accountId),
		accounts,
		getDictionary(),
	]);

	/*
	 * ⚠️ Un conto che non è (più) tuo NON deve produrre una pagina che mente: i
	 * grafici sarebbero filtrati su un id fantasma, cioè vuoti, sotto un chip che
	 * scrive «Tutti i conti».
	 *
	 * Il ritorno porta `?conto=` VUOTO e non niente: un parametro presente è
	 * un'istruzione («nessun conto») e batte il cookie, quindi la destinazione non
	 * può rimbalzare indietro in un ciclo.
	 */
	if (
		accountId &&
		!("error" in accountsResult) &&
		accountsResult.data.length > 0 &&
		!accountsResult.data.some((a) => a.id === accountId)
	) {
		redirect(`/analisi?periodo=${period}&conto=`);
	}

	// ⚠️ Una lettura fallita non è un periodo vuoto (#124). Il motivo è già nel
	// registro (`genericError`); il titolo e i chip restano.
	if ("error" in analytics) return <LoadError variant="group" message={t.analytics.loadError} />;

	const unit = t.analytics.trendUnit[period];
	const calendar = analytics.totals.spese > 0 ? analytics.calendar : null;

	return (
		/*
		 * Da 1280 due colonne (`stili.md`): a sinistra il flusso e il suo andamento,
		 * a destra, larga 400, dove vanno le spese. Sotto, una colonna nell'ordine
		 * del telefono.
		 */
		<div className="xl:flex xl:items-start xl:gap-10">
			<div className="xl:flex-1 xl:min-w-0">
				<AnalyticsHero
					period={period}
					asOf={analytics.asOf}
					totals={analytics.totals}
					difference={analytics.difference}
					isFirstPeriod={analytics.isFirstPeriod}
					accountId={accountId}
				/>
				<section aria-labelledby="analytics-trend-title" className="mt-8">
					{/* Che cosa è ogni colonna: la cifra in cima è di un mese, e il grafico ne mostra sei. */}
					<SectionTitle id="analytics-trend-title">
						{t.analytics.trendTitle}{" "}
						<span className="ms-1 text-note font-normal text-muted">{unit}</span>
					</SectionTitle>
					{/* Senza `key`: resta montato, e cambiando periodo le colonne passano
					    dall'altezza di prima alla nuova (29e). La lettura torna alla
					    colonna di adesso, come faceva la `key`. Il conto no: la `key`
					    del Suspense qui sopra rimonta tutto, e il grafico rinasce fermo. */}
					<FlowColumns
						scope={period}
						columns={analytics.columns}
						current={analytics.currentPoint}
						label={`${t.analytics.trendTitle}, ${unit}`}
					/>
				</section>
			</div>
			<div className="mt-8 xl:mt-0 xl:w-100 xl:shrink-0">
				<SpendingByCategory categories={analytics.categories} period={period} />
				{/* Quando si è speso, dopo dove (#168). Senza spese lo dice già la frase qui
				    sopra, e un mese di caselle vuote la ripeterebbe. */}
				{calendar && (
					<div className="mt-8">
						<SpendingCalendar days={calendar.days} today={calendar.today} />
					</div>
				)}
				<FixedOutflowsLink accountFiltered={accountId !== null} className={calendar ? "mt-8" : "mt-5"} />
			</div>
		</div>
	);
}
