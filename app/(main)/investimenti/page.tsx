import { Suspense } from "react";
import { redirect } from "next/navigation";
import AccountSelector from "@/components/features/AccountSelector";
import InvestmentsEmpty from "@/components/features/InvestmentsEmpty";
import InvestmentsOverview from "@/components/features/InvestmentsOverview";
import InvestmentsSkeleton from "@/components/features/InvestmentsSkeleton";
import RecentMovements from "@/components/features/RecentMovements";
import ViewedAccount from "@/components/features/ViewedAccount";
import LoadError from "@/components/UI/LoadError";
import PageHeader from "@/components/UI/PageHeader";
import { getSelectedAccount } from "@/lib/accounts-server";
import { logServerError } from "@/lib/errors";
import { getDictionary } from "@/lib/i18n/server";
import { INVESTMENT_MOVEMENT_TYPES } from "@/lib/investments";
import { getTransactions } from "../action";
import { getAccounts } from "../conti/actions";
import { getInvestments } from "./actions";

/** Quanti acquisti e vendite: cinque, come i versamenti di Obiettivi. */
const RECENT_MOVEMENTS = 5;

/**
 * `/investimenti` sulla v2 (30i): quanto hai versato, dove, e gli ultimi
 * acquisti e vendite.
 *
 * ⚠️ La pagina eredita il conto dal cookie, come la home e `/analisi`
 * (`getSelectedAccount`), e può farlo perché lo dichiara: il chip porta il nome
 * del conto ed è il comando per cambiarlo. Una pagina che filtra senza dirlo
 * somma un insieme e ne lascia credere un altro (#53).
 */
export default async function InvestimentiPage({
	searchParams,
}: {
	searchParams: Promise<{ conto?: string }>;
}) {
	const { conto } = await searchParams;
	const [{ id: accountId }, t] = await Promise.all([getSelectedAccount(conto), getDictionary()]);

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
			{/*
				⚠️ La `key` rimonta il contenuto quando cambia il conto: senza, si
				vedrebbero i numeri del conto di prima finché non arrivano i nuovi.
			*/}
			<Suspense
				key={accountId ?? "all"}
				fallback={<InvestmentsSkeleton title={t.investments.title} loadingLabel={t.common.loading} />}
			>
				<InvestimentiContent accountId={accountId} />
			</Suspense>
		</div>
	);
}

async function InvestimentiContent({ accountId }: { accountId: string | null }) {
	const [result, accountsResult, recent, t] = await Promise.all([
		getInvestments(accountId),
		getAccounts(),
		/*
		 * ⚠️ `soloOrigine`: le stesse righe che `getInvestments()` somma. Con le
		 * destinazioni, un acquisto arrivato sul conto guardato starebbe
		 * nell'elenco e non nel capitale.
		 */
		getTransactions({
			tipo: INVESTMENT_MOVEMENT_TYPES,
			conto: accountId ?? undefined,
			soloOrigine: true,
			limit: RECENT_MOVEMENTS,
		}),
		getDictionary(),
	]);

	/*
	 * ⚠️ I conti DEGRADANO, non bloccano: un errore qui non deve far sparire il
	 * capitale. Il selettore non compare e le righe non dicono il conto, come in
	 * home e in `/analisi`.
	 */
	const accounts = "error" in accountsResult ? [] : accountsResult.data;
	if ("error" in accountsResult) logServerError("[investimenti] getAccounts:", accountsResult.error);

	/*
	 * ⚠️ Un conto che non è (più) tuo NON deve produrre una pagina che mente: i
	 * dati sarebbero filtrati su un id fantasma, cioè vuoti, sotto un chip che
	 * scrive «Tutti i conti».
	 *
	 * Il ritorno porta `?conto=` VUOTO e non niente: un parametro presente è
	 * un'istruzione («nessun conto») e batte il cookie, quindi la destinazione non
	 * può rimbalzare indietro in un ciclo.
	 */
	if (accountId && accounts.length > 0 && !accounts.some((a) => a.id === accountId)) {
		redirect("/investimenti?conto=");
	}

	const header = (
		<div className="flex flex-col lg:flex-row lg:items-center lg:gap-5">
			{/* Di secondo livello sul telefono, dove si arriva dalla home (D11); dal
			    computer sta nella barra laterale, e la freccia non c'è. */}
			<PageHeader title={t.investments.title} backHref="/" backPhoneOnly />
			{accounts.length > 0 && (
				<div className="mt-2 lg:mt-0">
					<AccountSelector accounts={accounts} selectedId={accountId} basePath="/investimenti" />
				</div>
			)}
		</div>
	);

	// ⚠️ Una lettura fallita non è un elenco vuoto (#124). Il motivo è già nel
	// registro (`genericError`).
	if ("error" in result) {
		return (
			<>
				{header}
				<LoadError variant="group" message={t.investments.loadError} className="mt-5" />
			</>
		);
	}

	if (result.data.positions.length === 0) {
		return (
			<>
				{header}
				<InvestmentsEmpty oneAccount={accountId !== null} className="mt-5" />
			</>
		);
	}

	return (
		<>
			{header}
			{/*
				Da 1280 due colonne (`stili.md`): a sinistra ciò che somma, a destra,
				larga 400, l'elenco. Sotto, una colonna nell'ordine del telefono: a
				1024 il contenuto è largo ~690, e due colonne lo schiaccerebbero.
			*/}
			<div className="mt-5 xl:flex xl:items-start xl:gap-10">
				<div className="xl:flex-1 xl:min-w-0">
					<InvestmentsOverview data={result.data} />
				</div>
				<RecentMovements
					kind="investments"
					transactions={"error" in recent ? null : recent.data}
					accounts={accounts}
					viewedAccountId={accountId}
					className="mt-8 xl:mt-0 xl:w-100 xl:shrink-0"
				/>
			</div>
		</>
	);
}
