import { redirect } from "next/navigation";
import { SETTINGS_SUBPAGE } from "../layout-classes";
import PageHeader from "@/components/UI/legacy/PageHeader";
import EmailChangeForm from "@/components/features/EmailChangeForm";
import { getAccountContext } from "@/lib/account";
import { getI18n } from "@/lib/i18n/server";

export default async function ModificaEmailPage() {
	const account = await getAccountContext();
	const { t } = await getI18n();

	// Senza identità "email" non c'è una password con cui riautenticarsi:
	// l'indirizzo è quello del provider OAuth e va cambiato lì.
	if (!account.hasPasswordIdentity) redirect("/impostazioni");

	return (
		<div className={SETTINGS_SUBPAGE}>
			<PageHeader title={t.settings.editEmail} backHref="/impostazioni" backHiddenOnSplit />
			<EmailChangeForm currentEmail={account.email} />
		</div>
	);
}
