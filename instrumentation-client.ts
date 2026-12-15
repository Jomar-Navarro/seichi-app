import { rememberNavigation, type NavigationKind } from "@/lib/last-navigation";

/**
 * Next lo chiama all'inizio di ogni navigazione nel browser (#279). Qui si
 * annota soltanto che tipo è: deve restare leggero, gira prima dell'idratazione
 * e davanti a ogni tocco.
 */
export function onRouterTransitionStart(url: string, kind: NavigationKind) {
	rememberNavigation(kind, url);
}
