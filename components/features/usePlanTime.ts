import { useClientToday } from "./useClientNow";

/**
 * Se il mese del piano è finito, è in corso o deve arrivare. Lo dice il giorno del browser; il
 * mese del server vale finché la pagina non è viva, o la colonna comparirebbe un istante dopo.
 */
export function usePlanTime(month: string, serverMonth: string): "past" | "now" | "future" {
	const current = useClientToday()?.slice(0, 7) ?? serverMonth;
	return month < current ? "past" : month > current ? "future" : "now";
}
