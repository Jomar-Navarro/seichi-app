import { rememberNavigation, type NavigationKind } from "@/lib/last-navigation";
import { listenForOwnSteps } from "@/lib/own-steps";

// Prima di Next, o i passi dei pannelli li vedrebbe lui per primo (#389).
listenForOwnSteps();

/**
 * Next lo chiama all'inizio di ogni navigazione nel browser (#279). Qui si
 * annota soltanto che tipo è: deve restare leggero, gira prima dell'idratazione
 * e davanti a ogni tocco.
 */
export function onRouterTransitionStart(url: string, kind: NavigationKind) {
	rememberNavigation(kind, url);
}
