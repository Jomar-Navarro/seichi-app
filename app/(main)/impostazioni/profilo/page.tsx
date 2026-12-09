import PageHeader from "@/components/UI/legacy/PageHeader";
import { SETTINGS_SUBPAGE } from "../layout-classes";
import ProfileEditor from "@/components/features/ProfileEditor";
import { getAccountContext } from "@/lib/account";
import { getI18n } from "@/lib/i18n/server";

export default async function ProfiloPage() {
	const account = await getAccountContext();
	const { t } = await getI18n();

	return (
		<div className={SETTINGS_SUBPAGE}>
			<PageHeader title={t.settings.profilePhoto} backHref="/impostazioni" backHiddenOnSplit />
			<ProfileEditor
				fullName={account.fullName}
				avatarUrl={account.avatarUrl}
				initials={account.initials}
				email={account.email}
			/>
		</div>
	);
}
