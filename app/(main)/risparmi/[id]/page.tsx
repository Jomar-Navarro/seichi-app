import GoalDetailClient from "@/components/features/GoalDetailClient";
import LoadError from "@/components/UI/LoadError";
import PageHeader from "@/components/UI/PageHeader";
import { logServerError } from "@/lib/errors";
import { getDictionary } from "@/lib/i18n/server";
import { getAccountOptions } from "../../conti/actions";
import { SPLIT_COLUMN, SPLIT_PAGE } from "../../split-view";
import { loadGoals } from "../goals-data";

/**
 * Un obiettivo (30h, D24): quanto è stato messo via e tutti i suoi versamenti.
 * Gemella di `/conti/[id]`: da 1280 sta accanto alla lista, che è nel layout.
 *
 * ⚠️ Nessun numero ricalcolato: l'obiettivo è quello della lista
 * (`loadGoals()`), cercato per id. Un id malformato, di un altro utente o di un
 * obiettivo eliminato non c'è, e la pagina lo dice; un guasto di lettura è
 * un'altra cosa, con la sua frase e «Riprova».
 */
export default async function ObiettivoPage({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	const [result, accounts, t] = await Promise.all([loadGoals(), getAccountOptions(), getDictionary()]);
	// I nomi dei conti sono un aiuto: senza, le righe dicono la nota o il giorno.
	if ("error" in accounts) logServerError("[obiettivo] conti:", accounts.error);

	const goal = "data" in result ? result.data.find((g) => g.id === id) : undefined;

	return (
		<div className={SPLIT_PAGE}>
			<div className={SPLIT_COLUMN}>
				{goal ? (
					// `key`: la lista dei versamenti vive nel client, e non deve
					// sopravvivere passando da un obiettivo all'altro.
					<GoalDetailClient key={goal.id} goal={goal} accounts={"data" in accounts ? accounts.data : []} />
				) : (
					<>
						<PageHeader title={t.goals.title} backHref="/risparmi" backHiddenOnSplit />
						{"error" in result ? (
							<LoadError variant="group" message={t.goals.loadError} className="mt-6" />
						) : (
							<p className="mt-6 text-body text-muted">{t.goals.notFound}</p>
						)}
					</>
				)}
			</div>
		</div>
	);
}
