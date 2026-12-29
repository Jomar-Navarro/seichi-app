"use client";

import { useState, type SubmitEvent } from "react";
import { useDeviceAccounts } from "./DeviceAccountsProvider";
import { useSignOut } from "./useSignOut";

/**
 * «Esci» dove gli account possono essere più di uno (#292): allora chiede da quale, con `ExitDialog`.
 * Con uno solo esce subito. ⚠️ Il velo del PIN usa `useSignOut()`: da lì si esce sempre da tutti.
 *
 * @param beforeAsking Prima che la domanda si apra: una tendina si chiude, e ridà il fuoco al suo comando.
 */
export function useExit(beforeAsking?: () => void) {
	const { others } = useDeviceAccounts();
	const [asking, setAsking] = useState(false);
	const signOut = useSignOut();

	function exit() {
		if (others.length === 0) return signOut.signOut();
		beforeAsking?.();
		signOut.dismiss();
		setAsking(true);
	}

	return {
		...signOut,
		exit,
		/** Come in `useSignOut()`. Toccato prima dell'idratazione esce da tutti. */
		form: {
			...signOut.form,
			onSubmit: (e: SubmitEvent<HTMLFormElement>) => {
				e.preventDefault();
				exit();
			},
		},
		asking,
		stopAsking: () => setAsking(false),
		/** Mentre si chiede la frase sta nella domanda. */
		message: asking ? null : signOut.message,
		askingMessage: signOut.message,
	};
}

export type Exit = ReturnType<typeof useExit>;
