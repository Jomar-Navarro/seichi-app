"use client";

import { useState, useSyncExternalStore } from "react";
import { logClientError } from "@/lib/client-errors";
import { pushSummary, pushSupport, pushViewer, subscribePushSummary } from "@/lib/push-client";
import { connectDevice } from "./connect-device";
import { useI18n } from "./I18nProvider";

export type PushHere = "on" | "off" | "blocked" | "install" | "unsupported";

function read(): PushHere {
	const support = pushSupport();
	if (support !== "yes") return support === "install" ? "install" : "unsupported";
	const viewer = pushViewer();
	return viewer ? pushSummary(viewer.userId) : "off";
}

/** Le notifiche di questo dispositivo, viste da chi mette un avviso (#394), che le accende da lì. */
export function usePushHere() {
	const { t } = useI18n();
	const here = useSyncExternalStore(subscribePushSummary, read, () => "on");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function connect(asked: Promise<NotificationPermission>, after: () => void) {
		try {
			if ((await asked) !== "granted") return;
			const viewer = pushViewer();
			const res = viewer ? await connectDevice(viewer, true) : { error: t.push.saveFailed };
			if ("error" in res) setError(res.error);
		} catch (e) {
			logClientError("[notifiche] accese da un avviso:", e);
			setError(t.push.saveFailed);
		} finally {
			setBusy(false);
			after();
		}
	}

	return {
		here,
		busy,
		error,
		/** `after` a cosa finita, accese o no. */
		turnOn(after: () => void) {
			// ⚠️ La prima cosa dopo il tocco: Safari accetta la domanda solo dentro il gesto.
			const asked = Notification.requestPermission();
			setError(null);
			setBusy(true);
			void connect(asked, after);
		},
	};
}
