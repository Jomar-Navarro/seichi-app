/**
 * Chi è l'account attivo adesso, letto dal cookie di sessione di Supabase (#292). Serve a una pagina
 * rimasta aperta per accorgersi che un'altra scheda ha cambiato account. `null` se non c'è nessuno, o
 * se non si riesce a leggere: chi chiama non ne deduce niente.
 *
 * ⚠️ Solo per accorgersene, mai per decidere chi è l'utente: il cookie non è verificato (`cambio-account.md`).
 *
 * Il cookie si legge qui e non da `@supabase/ssr`: la libreria finirebbe in ogni pagina, e la sua
 * lettura può rinnovare la sessione. Il formato è suo: `active-user.test.ts` lo fa scrivere a lei, e
 * cade se un aggiornamento lo cambia.
 */
export function activeUserId(cookies: string, supabaseUrl: string): string | null {
	// Per nome intero: `localhost` tiene insieme i cookie di progetti diversi.
	const key = `sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`;
	const jar = new Map(cookies.split("; ").map((pair) => [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)]));

	// Intero, o a pezzi (`.0`, `.1`…) quando è troppo lungo per un cookie solo.
	let value = jar.get(key) ?? "";
	if (!value) for (let i = 0; jar.has(`${key}.${i}`); i++) value += jar.get(`${key}.${i}`);

	try {
		const base64 = value.replace(/^base64-/, "").replace(/-/g, "+").replace(/_/g, "/");
		// I caratteri accentati escono storpiati, e non importa: l'id è ASCII.
		const id: unknown = JSON.parse(atob(base64))?.user?.id;
		return typeof id === "string" ? id : null;
	} catch {
		return null;
	}
}
