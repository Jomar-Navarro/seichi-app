"use client";

import { useSyncExternalStore } from "react";
import { useI18n } from "@/components/features/I18nProvider";
import { isPinEnabledOnClient } from "@/lib/app-lock";

/*
 * «Attivo» o «Spento» accanto a «Blocco con PIN» (30f).
 *
 * ⚠️ Il cookie `seichi-lock-enabled` è solo la COPIA del PIN, che sta in
 * `localStorage` (#125, `lib/app-lock.ts`): su Safari ITP può sparire mentre
 * il PIN resta. Il server ha solo il cookie, quindi il suo valore è un primo
 * disegno; nel browser decide l'unione delle due fonti, la stessa regola del
 * blocco (`isPinEnabledOnClient`). Senza, chi ha il PIN leggerebbe «Spento».
 */
const subscribe = () => () => {};

export default function PinLockStatus({ serverEnabled }: { serverEnabled: boolean }) {
	const { t } = useI18n();
	const enabled = useSyncExternalStore(subscribe, isPinEnabledOnClient, () => serverEnabled);
	return enabled ? t.appLock.active : t.appLock.inactive;
}
