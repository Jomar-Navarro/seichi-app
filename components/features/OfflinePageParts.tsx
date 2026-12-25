"use client";

import { NotebookPen } from "lucide-react";
import { useState } from "react";
import Button from "@/components/UI/Button";
import CommandRow from "@/components/UI/CommandRow";
import { StoneGroup } from "@/components/UI/Surface";
import TextAction from "@/components/UI/TextAction";
import { plural } from "@/lib/i18n/format";
import type { OfflineBookmark } from "@/lib/offline-notes";
import { useI18n } from "./I18nProvider";
import OfflineNoteSheet from "./OfflineNoteSheet";
import { useOfflineBookmark, useOfflineNotes } from "./useOfflineNotes";

/*
 * Ciò che nella pagina senza rete dipende dal telefono (#309): se c'è un viaggio in cui
 * annotare, e quante spese aspettano.
 *
 * ⚠️ La pagina si apre senza PIN: di ciò che è annotato si dice SOLO quante sono, mai un
 * importo, una valuta o una nota.
 *
 * L'HTML arriva dal service worker e non sa niente di tutto questo: rende la pagina senza
 * «Annota», e il posto del bottone e della frase più lunga è già quello, così quando il
 * browser sa come stanno le cose niente si sposta.
 */

/** Sotto «Sei offline»: l'invito ad annotare finché non lo si è fatto, poi solo cosa aspettarsi. */
export function OfflineLead() {
	const { t } = useI18n();
	const bookmark = useOfflineBookmark();
	const notes = useOfflineNotes(bookmark?.account ?? null);
	const invite = bookmark !== null && notes.length === 0;
	return (
		<div className="mt-2 grid text-body text-muted text-balance">
			<p className={`col-start-1 row-start-1 ${invite ? "invisible" : ""}`}>{t.pwa.offlineDescription}</p>
			<p className={`col-start-1 row-start-1 ${invite ? "" : "invisible"}`}>{t.pwa.offlineInvite}</p>
		</div>
	);
}

export function OfflineActions() {
	const { t, locale } = useI18n();
	const bookmark = useOfflineBookmark();
	const notes = useOfflineNotes(bookmark?.account ?? null);
	/** Il segnalibro con cui il pannello si è aperto, o `null` da chiuso: tolto da un'altra scheda, chi sta scrivendo continua. */
	const [noting, setNoting] = useState<OfflineBookmark | null>(null);
	return (
		<div className="flex flex-col">
			{notes.length > 0 && (
				<StoneGroup className="mb-4">
					<CommandRow
						icon={<NotebookPen size={22} strokeWidth={1.5} />}
						label={plural(t.trips.offline.noted, notes.length, locale)}
						subtitle={t.trips.offline.notedHint}
						trailing="none"
					/>
				</StoneGroup>
			)}
			{bookmark ? (
				<Button onClick={() => setNoting(bookmark)}>{t.trips.offline.title}</Button>
			) : (
				<div aria-hidden className="h-13 lg:h-11" />
			)}
			{/* `reload`: con `next/link` un tocco senza rete resta in sospeso, e al ritorno della rete porterebbe via la pagina con ciò che si sta scrivendo. */}
			<TextAction href="/" reload size="body" className="mt-1 self-center">
				{t.pwa.offlineBack}
			</TextAction>
			{noting && <OfflineNoteSheet bookmark={noting} onClose={() => setNoting(null)} />}
		</div>
	);
}
