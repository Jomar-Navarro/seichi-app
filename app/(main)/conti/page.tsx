import { Suspense } from "react";
import { getAccounts } from "./actions";
import AccountsPageClient from "@/components/features/AccountsPageClient";
import AccountsSkeleton from "@/components/features/AccountsSkeleton";
import LoadError from "@/components/UI/LoadError";
import PageHeader from "@/components/UI/PageHeader";
import { getDictionary } from "@/lib/i18n/server";
import { logServerError } from "@/lib/errors";
import { CONTI_COLUMN, CONTI_PAGE } from "./layout-classes";

/**
 * `/conti` (30e). La lettura dei conti sta dentro un Suspense, così la pagina
 * risponde subito con lo scheletro (scheda §5) invece di tenere fermo il tocco
 * sulla barra finché il database risponde.
 *
 * ⚠️ Non un `loading.tsx`: varrebbe anche per `/conti/[id]`, che è un segmento
 * figlio, e il dettaglio di un conto si aprirebbe sullo scheletro della lista.
 */
export default async function ContiPage() {
	const t = await getDictionary();

	return (
		<div className={CONTI_PAGE}>
			<div className={CONTI_COLUMN}>
				<Suspense fallback={<AccountsSkeleton title={t.accounts.title} loadingLabel={t.common.loading} />}>
					<ContiContent />
				</Suspense>
			</div>
		</div>
	);
}

async function ContiContent() {
	const [result, t] = await Promise.all([getAccounts(), getDictionary()]);

	if ("error" in result) {
		logServerError("[conti] getAccounts:", result.error);
		/*
		 * Una lettura fallita, detta come tale (#124): il titolo resta, e sotto la
		 * frase con «Riprova». Fino alla 30e era una riga di testo grigio senza via
		 * d'uscita, e spariva anche il titolo.
		 */
		return (
			<>
				<PageHeader title={t.accounts.title} />
				<LoadError variant="group" message={t.accounts.loadError} className="mt-6" />
			</>
		);
	}

	return <AccountsPageClient accounts={result.data} />;
}
