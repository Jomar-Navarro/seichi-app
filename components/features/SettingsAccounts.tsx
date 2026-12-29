"use client";

import { UserPlus, X } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { unstable_isUnrecognizedActionError, unstable_rethrow } from "next/navigation";
import { forgetAccount } from "@/app/(main)/cambio-account-actions";
import { announce } from "@/components/UI/Announcer";
import Button from "@/components/UI/Button";
import CommandRow from "@/components/UI/CommandRow";
import ConfirmDialog from "@/components/UI/ConfirmDialog";
import { StoneGroup } from "@/components/UI/Surface";
import { logClientError } from "@/lib/client-errors";
import { fill } from "@/lib/i18n/format";
import type { OtherAccount } from "@/lib/portachiavi";
import DeviceAccountRow from "./DeviceAccountRow";
import { useDeviceAccounts } from "./DeviceAccountsProvider";
import { useI18n } from "./I18nProvider";
import SignInSheet from "./SignInSheet";
import { useAccountSwitch } from "./useAccountSwitch";
import { useIsOffline } from "./useIsOffline";

/**
 * Gli account di questo dispositivo in Impostazioni (#292). Con uno solo c'è `addRow`, l'ultima riga del
 * gruppo «Account»; con più d'uno `others`, il gruppo che gli sta sotto. `panels` sono il foglio
 * d'accesso e la conferma: stanno in chi li chiama, perché togliendo l'ultimo account il gruppo sparisce.
 */
export function useSettingsAccounts() {
	const { t } = useI18n();
	const device = useDeviceAccounts();
	const accounts = useAccountSwitch();
	const [removing, setRemoving] = useState<OtherAccount | null>(null);
	const [removed, setRemoved] = useState<OtherAccount | null>(null);
	const add = useRef<HTMLDivElement>(null);

	// La × toccata non c'è più: il fuoco va ad «Aggiungi un account», l'unico comando che resta sempre.
	useEffect(() => {
		if (removed) add.current?.querySelector("button")?.focus({ preventScroll: true });
	}, [removed]);

	const addRow = (
		<div ref={add}>
			<CommandRow icon={<UserPlus size={22} strokeWidth={1.5} />} label={t.accountSwitch.add} trailing="none" onClick={accounts.add} />
		</div>
	);
	return {
		addRow: device.others.length === 0 && addRow,
		others: device.others.length > 0 && (
			<>
				<StoneGroup>
					{device.others.map((account) => (
						<div key={account.userId} className="flex items-center min-h-16 pr-1.5">
							<DeviceAccountRow account={account} accounts={accounts} variant="settings" />
							<button
								type="button"
								onClick={() => setRemoving(account)}
								disabled={accounts.goingTo !== null}
								aria-label={fill(t.accountSwitch.remove, { name: account.displayName })}
								className="shrink-0 w-11 h-11 flex items-center justify-center rounded-full text-muted cursor-pointer press-small active:opacity-70 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-foreground"
							>
								<X size={20} strokeWidth={1.75} aria-hidden />
							</button>
						</div>
					))}
					{!device.full && addRow}
				</StoneGroup>
				{device.full && <p className="mt-3 text-note text-muted">{t.accountSwitch.full}</p>}
				{accounts.error && (
					<p role="alert" className="mt-2 px-5 text-note text-aka-ink">
						{accounts.error}
					</p>
				)}
			</>
		),
		panels: (
			<>
				{accounts.sheet && <SignInSheet account={accounts.sheet.account} onClose={accounts.closeSheet} />}
				{removing && (
					<RemoveAccountDialog
						account={removing}
						onClose={() => setRemoving(null)}
						onRemoved={() => {
							setRemoving(null);
							setRemoved(removing);
						}}
					/>
				)}
			</>
		),
	};
}

function RemoveAccountDialog({ account, onClose, onRemoved }: { account: OtherAccount; onClose: () => void; onRemoved: () => void }) {
	const { t } = useI18n();
	const isOffline = useIsOffline();
	const [error, setError] = useState<string | null>(null);
	const [pending, startTransition] = useTransition();
	const name = account.displayName;

	function remove() {
		if (isOffline) return setError(t.account.offline.needed);
		setError(null);
		startTransition(async () => {
			try {
				const result = await forgetAccount(account.userId);
				if ("error" in result) return setError(result.error);
				announce(fill(t.accountSwitch.removed, { name }));
				// Con l'elenco nuovo, già nella risposta: dopo un `await` una transizione va riaperta.
				startTransition(onRemoved);
			} catch (e) {
				unstable_rethrow(e);
				logClientError("[cambio account] rimozione:", e);
				if (!unstable_isUnrecognizedActionError(e)) setError(t.errors.authUnavailable);
			}
		});
	}

	// Senza rete un'action già partita non fallisce, aspetta (#341).
	const message = pending && isOffline ? t.account.offline.dropped : error;
	return (
		<ConfirmDialog title={fill(t.accountSwitch.removeTitle, { name })} onClose={onClose}>
			<p className="text-note text-muted mb-5">{t.accountSwitch.removeBody}</p>
			{message && (
				<p role="alert" className="-mt-2 mb-4 text-note text-aka-ink">
					{message}
				</p>
			)}
			<div className="flex flex-col gap-2.5">
				<Button size="compact" onClick={remove} disabled={pending}>
					{pending ? t.accountSwitch.wait : t.accountSwitch.removeConfirm}
				</Button>
				<Button size="compact" variant="secondary" onClick={onClose}>
					{t.common.cancel}
				</Button>
			</div>
		</ConfirmDialog>
	);
}
