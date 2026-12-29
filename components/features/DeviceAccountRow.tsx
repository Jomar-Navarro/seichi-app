"use client";

import { UserPlus } from "lucide-react";
import { useState } from "react";
import Avatar from "@/components/UI/Avatar";
import type { OtherAccount } from "@/lib/portachiavi";
import { useDeviceAccounts } from "./DeviceAccountsProvider";
import { useI18n } from "./I18nProvider";
import type { AccountSwitch } from "./useAccountSwitch";

const ROW =
	"flex items-center text-left cursor-pointer hover:bg-selected active:bg-selected disabled:opacity-50 disabled:cursor-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground";

// Classi per intero: lo scanner di Tailwind legge il testo, non il codice.
const VARIANT = {
	menu: { row: "gap-3 px-4 min-h-14 w-full", avatar: 32, name: "text-sm", email: "text-caption text-secondary" },
	settings: { row: "gap-3.5 pl-4 py-3 flex-1 min-w-0 self-stretch", avatar: 40, name: "text-body", email: "text-note text-muted" },
};

/** Un altro account di questo dispositivo: un tocco, e ci si passa (#292). */
export default function DeviceAccountRow({
	account,
	accounts,
	variant,
}: {
	account: OtherAccount;
	accounts: AccountSwitch;
	variant: keyof typeof VARIANT;
}) {
	const { t } = useI18n();
	const { switching } = useDeviceAccounts();
	// La foto è quella di quando l'account è stato messo da parte: cambiata altrove, il file non c'è più.
	const [broken, setBroken] = useState(false);
	const going = accounts.goingTo === account.userId;
	const style = VARIANT[variant];
	return (
		<button
			type="button"
			onClick={() => accounts.go(account)}
			// Quella toccata non si spegne: perderebbe il fuoco.
			disabled={switching && !going}
			aria-disabled={going || undefined}
			className={`${ROW} ${style.row}`}
		>
			{/* Le iniziali non si leggono: il nome comincerebbe con «SC». */}
			<span aria-hidden className="shrink-0">
				<Avatar
					src={broken ? null : account.avatarUrl}
					initials={account.initials}
					size={style.avatar}
					onError={() => setBroken(true)}
				/>
			</span>
			<span className="flex-1 min-w-0 flex flex-col">
				<span className={`font-medium truncate ${style.name}`}>
					<span className="sr-only">{t.accountSwitch.switchTo} </span>
					{account.displayName}
				</span>
				<span className={`truncate ${style.email}`}>{going ? t.accountSwitch.wait : account.email}</span>
			</span>
		</button>
	);
}

/*
 * Quattro righe, quante possono essere. Su uno schermo basso l'elenco scorre da solo e l'ultima riga
 * resta a metà, così si capisce: i comandi sotto (304 al più) devono restare a vista.
 */
const LIST_HEIGHT = "min(14rem, max(5.25rem, round(down, 100dvh - 21.75rem, 3.5rem) + 1.75rem))";

/** In cima al menu del nome: gli altri account e «Aggiungi un account». Con uno solo non c'è niente. */
export function AccountMenuRows({ accounts }: { accounts: AccountSwitch }) {
	const { t } = useI18n();
	const { others, full, switching } = useDeviceAccounts();
	if (others.length === 0) return null;
	return (
		<>
			<div className="overflow-y-auto overscroll-contain scrollbar-none" style={{ maxHeight: LIST_HEIGHT }}>
				{others.map((account) => (
					<DeviceAccountRow key={account.userId} account={account} accounts={accounts} variant="menu" />
				))}
			</div>
			{accounts.error && (
				<p role="alert" className="px-4 pb-3 text-note text-aka-ink">
					{accounts.error}
				</p>
			)}
			{!full && (
				<button type="button" onClick={accounts.add} disabled={switching} className={`${ROW} gap-3 px-4 h-12 w-full`}>
					<span className="w-8 flex justify-center shrink-0">
						<UserPlus size={18} strokeWidth={1.5} className="text-secondary" aria-hidden />
					</span>
					<span className="text-sm font-medium">{t.accountSwitch.add}</span>
				</button>
			)}
		</>
	);
}
