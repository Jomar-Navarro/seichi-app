/**
 * Le domande sull'onboarding, ognuna con una risposta sola (#294).
 *
 * «Va FATTO?» la fanno in tre: il login, `/callback` e il proxy. «Si può ANCORA
 * fare?» la fa il layout di `(onboarding)`, e le compone tutte e due: finché manca
 * la valuta o mancano le categorie. Non sono la stessa regola (il perché è nel
 * layout), ma i pezzi sì, e stanno qui: tre copie di `!profile?.currency`
 * divergono alla prima che cambia.
 *
 * Funzioni pure, senza rete: il proxy le usa a ogni richiesta.
 * Storia: docs/storia/issue-294-onboarding-a-meta.md.
 */

/** Dove comincia, e dove torna chi non l'ha mai cominciato. */
export const ONBOARDING_START = "/start";

/** L'ultimo passo, le categorie: dove porta l'invito di chi si è fermato prima. */
export const ONBOARDING_CATEGORIES = "/category";

/**
 * L'onboarding va fatto: il profilo non ha una valuta, o non c'è proprio.
 *
 * ⚠️ Si chiede solo di una lettura RIUSCITA. Un errore non è un profilo vuoto
 * (#116): chi chiama lo guarda prima, e nel dubbio lascia passare.
 */
export function needsOnboarding(profile: { currency: string | null } | null): boolean {
	return !profile?.currency;
}

/**
 * I tipi che dicono se l'ultimo passo è stato finito: senza una categoria di
 * spesa o di entrata un movimento non si classifica.
 *
 * ⚠️ Non «una categoria qualsiasi»: un obiettivo È una categoria (`risparmio`), e
 * crearne uno, che è una delle voci dei primi passi, spegnerebbe l'invito e
 * chiuderebbe `/category` a chi non ha mai scelto niente.
 */
export const ONBOARDING_CATEGORY_TYPES = ["spesa", "entrata"];

/**
 * Nessuna categoria fra quelle di `ONBOARDING_CATEGORY_TYPES`: l'ultimo passo
 * non è mai stato finito. Chi conta filtra su quella lista, sempre.
 *
 * ⚠️ Non «nessuna del tipo a schermo»: con una sola il layout dell'onboarding
 * rimanda in home, e un invito mostrato lì porterebbe in tondo.
 */
export function hasNoCategories(count: number): boolean {
	return count === 0;
}

/**
 * I percorsi che il rimando a `/start` lascia stare: l'onboarding stesso, le
 * rotte `api/` (non sono pagine), e l'eliminazione dell'account — chi si è
 * registrato per sbaglio deve potersene andare senza configurare niente. Le
 * pagine pubbliche e le uscite (`/signout`, `/auth/signout`) le esenta già il
 * proxy, con `PUBLIC_PATHS`.
 */
const GATE_EXEMPT = [ONBOARDING_START, "/preference", ONBOARDING_CATEGORIES, "/api", "/impostazioni/elimina"];

/**
 * Se questa richiesta, di chi deve ancora fare l'onboarding, va mandata a
 * `/start`.
 *
 * ⚠️ Solo le letture di una pagina. Una server action è una POST all'indirizzo
 * della pagina: rimandarla la romperebbe invece di guidare chi l'ha chiamata.
 */
export function gateAppliesTo(method: string, pathname: string): boolean {
	if (method !== "GET" && method !== "HEAD") return false;
	return !GATE_EXEMPT.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}
