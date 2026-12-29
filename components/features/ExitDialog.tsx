"use client";

import { Suspense, use, useState } from "react";
import Button from "@/components/UI/Button";
import ConfirmDialog from "@/components/UI/ConfirmDialog";
import { fill } from "@/lib/i18n/format";
import { distinctName } from "@/lib/profile";
import { useDeviceAccounts } from "./DeviceAccountsProvider";
import { useI18n } from "./I18nProvider";
import type { Exit } from "./useExit";

/** L'account in uso, se si sa. La barra laterale ne ha solo la promise del layout. */
type CurrentName = string | undefined | Promise<{ displayName: string } | null>;

/** «Da quale account esci?» (#292). */
export default function ExitDialog({ exit, name }: { exit: Exit; name: CurrentName }) {
	const { t } = useI18n();
	const { others } = useDeviceAccounts();
	const [choice, setChoice] = useState<"this" | "all" | null>(null);
	const words = t.accountSwitch.exit;

	function leave(from: "this" | "all") {
		setChoice(from);
		if (from === "this") exit.signOutOnlyThis();
		else exit.signOut();
	}

	return (
		<ConfirmDialog title={words.title} onClose={exit.stopAsking}>
			<p className="text-note text-muted mb-5 wrap-break-word">
				{/* Si esce anche se il nome non arriva. */}
				<Suspense fallback={<Consequence />}>
					<Consequence name={name} />
				</Suspense>
			</p>
			{exit.askingMessage && (
				<p role="alert" className="-mt-2 mb-4 text-note text-aka-ink">
					{exit.askingMessage}
				</p>
			)}
			<div className="flex flex-col gap-2.5">
				<Button size="compact" onClick={() => leave("this")} disabled={exit.pending}>
					{exit.pending && choice === "this" ? t.accountSwitch.wait : words.onlyThis}
				</Button>
				<Button size="compact" variant="secondary" onClick={() => leave("all")} disabled={exit.pending}>
					{exit.pending && choice === "all" ? t.accountSwitch.wait : words.all[others.length + 1]}
				</Button>
				<Button size="compact" variant="secondary" onClick={exit.stopAsking} disabled={exit.pending}>
					{t.common.cancel}
				</Button>
			</div>
		</ConfirmDialog>
	);
}

/** Il prossimo è il primo dell'elenco: è l'ordine in cui li prova `switchToNextAccount()`. */
function Consequence({ name }: { name?: CurrentName }) {
	const { t } = useI18n();
	const { others } = useDeviceAccounts();
	const current = name instanceof Promise ? use(name)?.displayName : name;
	const words = t.accountSwitch.exit;
	const next = others[0] && distinctName(others[0], [...others, { displayName: current }]);
	return (
		<>
			{current && `${fill(words.using, { name: current })} `}
			{next && fill(words.next, { name: next })}
		</>
	);
}
