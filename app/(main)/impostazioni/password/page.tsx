import { redirect } from "next/navigation";
import { SETTINGS_SUBPAGE } from "../layout-classes";
import PageHeader from "@/components/UI/legacy/PageHeader";
import PasswordChangeForm from "@/components/features/PasswordChangeForm";
import { getAccountContext } from "@/lib/account";
import { getI18n } from "@/lib/i18n/server";

export default async function CambiaPasswordPage() {
	const account = await getAccountContext();
	const { t } = await getI18n();

	// Gli account creati solo via Google/Facebook non hanno una password
	if (!account.hasPasswordIdentity) redirect("/impostazioni");

	return (
		<div className={SETTINGS_SUBPAGE}>
			<PageHeader title={t.settings.changePassword} backHref="/impostazioni" backHiddenOnSplit />
			<PasswordChangeForm />
		</div>
	);
}
