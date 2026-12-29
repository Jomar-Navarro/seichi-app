"use client";

import { useEffect } from "react";
import { activeUserId } from "@/lib/active-user";

const CHANNEL = "seichi-account";

/** Di chi è questo documento: il primo utente per cui è stato reso. Solo nel browser. */
let owner: string | null = null;

/** Dopo tanto la pagina è ancora questa: la navigazione si è persa, e si riprova. */
const RETRY_MS = 10_000;
let retry: ReturnType<typeof setTimeout> | undefined;

/**
 * Lascia la pagina. Finché quella nuova non arriva questa non risponde più: con una rete lenta un
 * «Salva» toccato intanto scriverebbe sull'account sbagliato.
 *
 * ⚠️ La navigazione si può perdere (Esc, o il passo indietro di un pannello che si chiude), e una pagina
 * che non risponde e non se ne va è un'app bloccata: si riprova, da sé e a ogni ritorno.
 */
function leave() {
	document.body.inert = true;
	// La home e non un ricaricamento: il dettaglio di un conto dell'altro account direbbe «non trovato».
	window.location.replace("/");
	clearTimeout(retry);
	retry = setTimeout(leave, RETRY_MS);
}

/**
 * La scheda rimasta indietro (#292). La sessione è una per tutto il browser: cambiato account in una
 * scheda, le altre mostrano ancora quello di prima, e ciò che vi si salva finisce sul nuovo.
 *
 * - Chi torna su una scheda (`visibilitychange`, `focus`) la trova dell'account attivo.
 * - Una scheda a vista in un'altra finestra non «torna»: glielo dice la pagina appena aperta.
 * - Una scheda nascosta aspetta di essere guardata: se intanto si torna all'account di prima, ciò che
 *   vi era scritto a metà c'è ancora.
 * - L'account può cambiare anche sotto la stessa pagina, come dopo un'eliminazione: ciò che l'app tiene
 *   in memoria era dell'altro, e si riparte da una pagina intera.
 *
 * Sta nei layout di `(main)` e di `(onboarding)`: anche lì si scrive.
 */
export default function StaleTabGuard({ userId }: { userId: string }) {
	useEffect(() => {
		owner ??= userId;
		if (owner !== userId) return leave();

		const check = () => {
			if (document.visibilityState !== "visible") return;
			const active = activeUserId(document.cookie, process.env.NEXT_PUBLIC_SUPABASE_URL!);
			if (active && active !== userId) leave();
		};
		const channel = new BroadcastChannel(CHANNEL);
		channel.onmessage = ({ data }) => {
			if (data !== userId) check();
		};
		channel.postMessage(userId);
		document.addEventListener("visibilitychange", check);
		window.addEventListener("focus", check);
		// L'account può essere cambiato mentre questa pagina arrivava, quando nessuno ascoltava ancora.
		check();
		return () => {
			channel.close();
			document.removeEventListener("visibilitychange", check);
			window.removeEventListener("focus", check);
		};
	}, [userId]);

	return null;
}
