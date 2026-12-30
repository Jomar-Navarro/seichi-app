import { redirect } from "next/navigation";
import { SETTINGS_SUBPAGE } from "../layout-classes";
import PushSettings from "@/components/features/PushSettings";
import LoadError from "@/components/UI/LoadError";
import PageHeader from "@/components/UI/PageHeader";
import { requireUser } from "@/lib/auth";
import { logServerError } from "@/lib/errors";

/** `/impostazioni/notifiche` (#167): gli avvisi sul telefono. */
export default async function NotifichePage() {
	const { supabase, user, t } = await requireUser();
	if (!user) redirect("/sign");
	const { data, error } = await supabase
		.from("push_subscriptions")
		.select("endpoint, renewals")
		.eq("user_id", user.id)
		.is("gone_at", null);
	if (error) logServerError("[notifiche] lettura:", error.message);

	return (
		<div className={SETTINGS_SUBPAGE}>
			{/* La freccia anche da 1280: nell'elenco accanto questa pagina non c'è, come Preferenze da cui si apre. */}
			<PageHeader title={t.push.title} backHref="/impostazioni" />
			{error ? (
				<LoadError message={t.push.loadError} className="mt-6" />
			) : (
				<PushSettings userId={user.id} sessionId={user.sessionId} saved={data} />
			)}
		</div>
	);
}
