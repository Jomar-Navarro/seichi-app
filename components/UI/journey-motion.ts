/**
 * Dalla riga al dettaglio (Fase 29d, #282; scheda del movimento §4.3): la parte
 * con il DOM del viaggio. La matematica sta in `lib/journey.ts`.
 *
 * I segni: la riga marca il suo nome e la sua cifra con `data-journey-source`,
 * la testata del dettaglio il titolo e la cifra grande con `data-journey-target`,
 * tutti con `data-journey-id` (l'id del conto o dell'obiettivo).
 */
import { useUIStore } from "@/store/useUIStore";
import type { JourneyPreview } from "@/lib/journey";

export type JourneyPart = "name" | "amount";

export const SOURCE_ATTR = "data-journey-source";
export const TARGET_ATTR = "data-journey-target";
export const ID_ATTR = "data-journey-id";

/** I segni di una parte, da spargere su un elemento. */
export function sourceMark(part: JourneyPart, id: string | undefined) {
	return id ? { [SOURCE_ATTR]: part, [ID_ATTR]: id } : {};
}

export function targetMark(part: JourneyPart, id: string | undefined) {
	return id ? { [TARGET_ATTR]: part, [ID_ATTR]: id } : {};
}

/**
 * Il tocco sulla riga: lo scheletro del dettaglio saprà nome e cifra. Si chiama
 * dall'`onClick` del link, che non si ferma: la navigazione parte comunque.
 */
export function departFrom(row: HTMLElement, preview: JourneyPreview) {
	useUIStore.getState().setJourneyPreview(preview);
	void row;
}
