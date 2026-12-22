import { redirect } from "next/navigation";
import { getAccount } from "../actions";
import AccountDetailClient from "@/components/features/AccountDetailClient";
import PageHeader from "@/components/UI/PageHeader";
import { getDictionary } from "@/lib/i18n/server";
import { SPLIT_COLUMN, SPLIT_PAGE } from "../../split-view";

/**
 * L'estratto conto — "apre il conto" (issue #62), non la lista movimenti
 * filtrata: qui si vedono anche i fatti del conto (saldo iniziale), invisibili
 * in `/transazioni?conto=`. Nella stessa colonna da 640 di `/conti` (30e);
 * da 1280 accanto alla lista, che sta nel layout (#261).
 *
 * ⚠️ Nessun numero ricalcolato: `getAccount()` legge `account_balances`, e la
 * lista sotto (`AccountDetailClient`) legge `getTransactions({ conto })` —
 * la stessa funzione che alimenta `/transazioni`. È il vincolo che la issue
 * pone esplicitamente per questa pagina.
 */
export default async function AccountDetailPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const [result, t] = await Promise.all([getAccount(id), getDictionary()]);

	if ("error" in result) {
		/*
		 * ⚠️ Un id malformato, un conto altrui e un guasto di rete finiscono
		 * tutti qui, con testi diversi: `getAccount()` distingue già "non
		 * trovato" da un errore di lettura vero, quindi questa pagina non deve
		 * rifare quella distinzione — la eredita.
		 */
		return (
			<div className={SPLIT_PAGE}>
				<div className={SPLIT_COLUMN}>
					<PageHeader title={t.accounts.title} backHref="/conti" backHiddenOnSplit />
					<p className="mt-6 text-body text-muted">{result.error}</p>
				</div>
			</div>
		);
	}

	// Il conto di un viaggio si legge dal viaggio (#305): qui sarebbe un conto senza comandi.
	if (result.data.trip_id) redirect(`/viaggi/${result.data.trip_id}`);

	return (
		<div className={SPLIT_PAGE}>
			<div className={SPLIT_COLUMN}>
				{/*
					`key`: l'intestazione e il saldo vengono dal server, la lista dal
					client; passando da un conto all'altro lo stato della lista (righe,
					«Carica altri») non deve sopravvivere al conto di prima.
				*/}
				<AccountDetailClient key={result.data.id} account={result.data} />
			</div>
		</div>
	);
}
