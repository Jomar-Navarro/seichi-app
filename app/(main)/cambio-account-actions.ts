"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { authErrorMessage } from "@/lib/errors";
import { isEnded, removeKey } from "@/lib/portachiavi";
import { readKeys, renewKey, writeKeys } from "@/lib/portachiavi-server";

export type ForgetResult = { success: true } | { error: string };

/** Toglie un account da questo dispositivo (#292). L'attivo non cambia: a cambiarlo è `/auth/cambio`. */
export async function forgetAccount(userId: string): Promise<ForgetResult> {
	const { user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const key = (await readKeys()).find((item) => item.userId === userId);
	// Dimenticare non basta: la sessione va chiusa sul server, o la chiave si tiene.
	const renewed = key && (await renewKey(key));
	if (!renewed) {
		// Già tolta, da un'altra scheda.
	} else if ("error" in renewed) {
		if (!isEnded(renewed.error)) return { error: authErrorMessage("cambio account: rimozione", renewed.error, t) };
	} else {
		const { error } = await renewed.client.auth.signOut({ scope: "local" });
		if (error) return { error: authErrorMessage("cambio account: rimozione", error, t) };
		await writeKeys(removeKey(await readKeys(), renewed.session.user.id));
	}

	revalidatePath("/", "layout");
	return { success: true };
}
