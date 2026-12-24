import { signOut } from "@/app/(main)/impostazioni/actions";
import { noteUnrecognizedAction } from "@/lib/new-version";

/**
 * «Esci» nei moduli dell'app (#301). Dopo un deploy l'action non esiste più, e
 * un `<form action={signOut}>` nudo nella barra laterale, fuori da
 * `(main)/error.tsx`, sostituiva tutta l'app con la pagina d'errore di Next.
 * Qui si ferma solo quel rifiuto, che l'avviso di versione nuova spiega; il
 * resto passa, `redirect()` compreso, che per Next è un'eccezione.
 */
export async function signOutOrNotice() {
	try {
		await signOut();
	} catch (e) {
		if (!noteUnrecognizedAction([e])) throw e;
	}
}
