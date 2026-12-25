import PageHeader from "@/components/UI/legacy/PageHeader";
import { SETTINGS_SUBPAGE } from "../layout-classes";
import DeleteAccountFlow from "@/components/features/DeleteAccountFlow";
import { getAccountContext } from "@/lib/account";
import { getI18n } from "@/lib/i18n/server";

export default async function EliminaAccountPage() {
	const account = await getAccountContext();
	const { t } = await getI18n();

	return (
		<div className={SETTINGS_SUBPAGE}>
			<PageHeader
				title={t.settings.deleteAccount}
				backHref="/impostazioni" backHiddenOnSplit
				// L'inchiostro, non l'accento pieno: sul chiaro l'accento sta a circa 3:1 (#170).
				tone="var(--ink-aka)"
				className="mb-5.5"
			/>
			<DeleteAccountFlow
				userId={account.userId}
				email={account.email}
				hasPasswordIdentity={account.hasPasswordIdentity}
			/>
		</div>
	);
}
