"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Bell, ListChecks, Repeat, Send } from "lucide-react";
import { removePushDevice, sendTestPush } from "@/app/(main)/impostazioni/notifiche/actions";
import { useI18n } from "@/components/features/I18nProvider";
import CommandRow from "@/components/UI/CommandRow";
import { StoneGroup } from "@/components/UI/Surface";
import Switch from "@/components/UI/Switch";
import { isComputer, subscribeComputer } from "@/lib/app-lock";
import { logClientError } from "@/lib/client-errors";
import { currentSubscription, describe, pushSupport, readNote, writeNote } from "@/lib/push-client";
import { connectDevice } from "./connect-device";

/**
 * Le notifiche di questo dispositivo (#167). Il permesso si chiede solo toccando l'interruttore: una
 * domanda che arriva da sé si rifiuta, e il rifiuto si toglie solo dalle impostazioni del telefono.
 *
 * Accese vuol dire che ci sono tutte e tre: il permesso, l'iscrizione del browser e la riga di questo
 * account nel database.
 */
type Device = "loading" | "install" | "unsupported" | "blocked" | "off" | "on";

export default function PushSettings({
	userId,
	sessionId,
	saved,
}: {
	userId: string;
	sessionId: string;
	/** I dispositivi di questo account, dal database. */
	saved: { endpoint: string; renewals: boolean }[];
}) {
	const { t } = useI18n();
	const onComputer = useSyncExternalStore(subscribeComputer, isComputer, () => false);
	const [device, setDevice] = useState<Device>("loading");
	const [renewals, setRenewals] = useState(true);
	/** Ciò che il server ha confermato: dopo un guasto si torna qui, non al contrario dell'ultimo tocco. */
	const savedRenewals = useRef(true);
	const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);
	const [testing, setTesting] = useState(false);
	/** Dove sta andando l'interruttore, finché il server non risponde. */
	const [turning, setTurning] = useState<boolean | null>(null);
	/** I tocchi si fanno in fila, uno alla volta: un secondo tocco non si perde e non incrocia il primo. */
	const queue = useRef<Promise<void>>(Promise.resolve());
	const waiting = useRef(0);

	useEffect(() => {
		let alive = true;
		async function read() {
			const support = pushSupport();
			if (support !== "yes") return setDevice(support === "install" ? "install" : "unsupported");
			if (Notification.permission === "denied") return setDevice("blocked");
			const subscription = Notification.permission === "granted" ? await currentSubscription() : null;
			const row = saved.find((s) => s.endpoint === subscription?.endpoint);
			if (!alive || waiting.current > 0) return;
			setDevice(row ? "on" : "off");
			if (row && subscription) {
				setRenewals(row.renewals);
				savedRenewals.current = row.renewals;
				const { endpoint, timeZone } = describe(subscription);
				writeNote(userId, { endpoint, timeZone, renewals: row.renewals, sessionId, checked: Date.now() });
			}
			// Il servizio ha detto che non c'era più. Di un'altra sessione no: le sta riaccendendo `PushSync`.
			else if (readNote(userId)?.sessionId === sessionId) writeNote(userId, null);
		}
		read().catch((e) => {
			logClientError("[notifiche] lettura del dispositivo:", e);
			if (alive) setDevice("off");
		});
		return () => {
			alive = false;
		};
	}, [saved, userId, sessionId]);

	// Chi le ha bloccate le riconsente fuori dall'app, e torna qui.
	useEffect(() => {
		const check = () => {
			if (document.visibilityState !== "visible" || pushSupport() !== "yes") return;
			const { permission } = Notification;
			setDevice((d) => (permission === "denied" ? "blocked" : d === "blocked" ? "off" : d));
		};
		document.addEventListener("visibilitychange", check);
		return () => document.removeEventListener("visibilitychange", check);
	}, []);

	/** `work` torna la frase dell'errore, o niente. Un lavoro fallito disfa ciò che il tocco aveva già mostrato. */
	function run(work: () => Promise<string | void>, failure: string, undo?: () => void) {
		waiting.current++;
		setMessage(null);
		queue.current = queue.current.then(async () => {
			let failed: string | void;
			try {
				failed = await work();
			} catch (e) {
				logClientError("[notifiche]", e);
				failed = failure;
			}
			if (failed) {
				undo?.();
				setMessage({ text: failed, failed: true });
			}
			if (--waiting.current === 0) setTurning(null);
		});
	}

	async function save(nextRenewals: boolean) {
		const res = await connectDevice({ userId, sessionId }, nextRenewals);
		if ("error" in res) return res.error;
		savedRenewals.current = nextRenewals;
	}

	function turnOn() {
		// ⚠️ La prima cosa dopo il tocco: Safari accetta la domanda solo dentro il gesto.
		const asked = Notification.requestPermission();
		setTurning(true);
		run(async () => {
			const permission = await asked;
			// Chiusa senza rispondere («default») si può richiedere: non è bloccata.
			if (permission !== "granted") return setDevice(permission === "denied" ? "blocked" : "off");
			const failed = await save(renewals);
			if (!failed) setDevice("on");
			return failed;
		}, t.push.saveFailed);
	}

	function turnOff() {
		setTurning(false);
		run(async () => {
			const subscription = await currentSubscription();
			const res = subscription && (await removePushDevice(subscription.endpoint));
			if (res && "error" in res) return res.error;
			writeNote(userId, null);
			setDevice("off");
		}, t.push.saveFailed);
	}

	function toggleRenewals(next: boolean) {
		setRenewals(next);
		run(() => save(next), t.push.saveFailed, () => setRenewals(savedRenewals.current));
	}

	function test() {
		if (testing) return;
		setTesting(true);
		run(async () => {
			try {
				const subscription = await currentSubscription();
				const res = subscription ? await sendTestPush(subscription.endpoint) : ({ gone: true } as const);
				if ("error" in res) return res.error;
				if ("success" in res) return setMessage({ text: t.push.testSent, failed: false });
				writeNote(userId, null);
				setDevice("off");
				return t.push.testGone;
			} finally {
				setTesting(false);
			}
		}, t.push.testFailed);
	}

	const hint: Record<Device, string | null> = {
		loading: null,
		install: t.push.install,
		unsupported: t.push.unsupported,
		blocked: onComputer ? t.push.blockedComputer : t.push.blockedPhone,
		off: t.push.offHint,
		on: null,
	};

	// Il resto compare a cosa fatta: prima non c'è niente da regolare né da provare.
	const on = device === "on" && turning === null;
	const note = turning === null ? hint[device] : null;

	return (
		<div className="mt-6 flex flex-col gap-8">
			<section aria-label={t.push.title}>
				<StoneGroup>
					<SwitchRow icon={<Bell {...ICON} />} label={t.push.thisDevice}>
						<Switch
							checked={turning ?? device === "on"}
							disabled={device !== "on" && device !== "off"}
							onChange={(next) => (next ? turnOn() : turnOff())}
							label={t.push.switchLabel}
						/>
					</SwitchRow>
					{on && (
						<CommandRow
							icon={<Send {...ICON} />}
							label={testing ? t.push.sending : t.push.sendTest}
							trailing="none"
							onClick={test}
						/>
					)}
				</StoneGroup>
				{note && <p className="mt-3 px-5 text-note text-muted">{note}</p>}
				{/* Sempre montata: una regione che nasce col suo testo non si annuncia. */}
				<p role="status" className={`px-5 text-note ${message ? "mt-3" : ""} ${message?.failed ? "text-aka-ink" : "text-muted"}`}>
					{message?.text}
				</p>
			</section>

			{on && (
				<section aria-labelledby="cosa-arriva">
					<h2 id="cosa-arriva" className="text-section mb-3">
						{t.push.what}
					</h2>
					<StoneGroup>
						<SwitchRow icon={<Repeat {...ICON} />} label={t.push.renewals} subtitle={t.push.renewalsHint}>
							<Switch checked={renewals} onChange={toggleRenewals} label={t.push.renewals} />
						</SwitchRow>
						{/* Niente interruttore: si sceglie uno per uno, dove si scrivono (#394). */}
						<SwitchRow icon={<ListChecks {...ICON} />} label={t.push.tripAlerts} subtitle={t.push.tripAlertsHint} />
					</StoneGroup>
				</section>
			)}
		</div>
	);
}

const ICON = { size: 22, strokeWidth: 1.5 } as const;

function SwitchRow({ icon, label, subtitle, children }: { icon: ReactNode; label: string; subtitle?: string; children?: ReactNode }) {
	return (
		<div className="flex items-center gap-3.5 min-h-14 pl-5 pr-4 py-3 text-foreground">
			<span aria-hidden className="shrink-0 flex text-muted">
				{icon}
			</span>
			<span className="flex-1 min-w-0 flex flex-col">
				<span className="text-body font-medium wrap-break-word">{label}</span>
				{subtitle && <span className="text-note text-muted wrap-break-word">{subtitle}</span>}
			</span>
			{children}
		</div>
	);
}
