"use client";

import { NotebookPen } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import CommandRow from "@/components/UI/CommandRow";
import { StoneGroup } from "@/components/UI/Surface";
import { beforeNextPanel, whenModalEntryGone } from "@/components/UI/useCloseOnBack";
import { plural } from "@/lib/i18n/format";
import { noteTrip, removeOfflineNotes, type OfflineNote } from "@/lib/offline-notes";
import { newTripExpenseHref } from "@/lib/trips";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "./I18nProvider";
import NotedSheet from "./NotedSheet";
import { useOfflineBookmark, usePendingNotes } from "./useOfflineNotes";

/**
 * «1 spesa da confermare» in cima alla home (#351): tutte quelle annotate senza rete su questo
 * telefono. Una del viaggio si conferma nel suo pannello, che ha bisogno del viaggio e sta là;
 * le altre nel pannello del movimento, qui sopra.
 *
 * Il server non sa che ci sono: la riga compare con l'idratazione, e sta sopra il vetro solo
 * quando c'è qualcosa da fare.
 */
export default function HomeNoted({
	account,
	trips,
	saved,
}: {
	account: string;
	/** Gli id dei viaggi aperti. */
	trips: string[];
	/** Gli id dei movimenti e delle spese di viaggio che la home mostra già. */
	saved: string[];
}) {
	const { t, locale } = useI18n();
	const router = useRouter();
	const notes = usePendingNotes(account, saved);
	const current = useOfflineBookmark()?.trip?.id;
	const openNotedMovement = useUIStore((s) => s.openNotedMovement);
	const closeTransactionModal = useUIStore((s) => s.closeTransactionModal);
	const [listed, setListed] = useState(false);
	// L'ultima è stata eliminata: l'elenco vuoto si chiude.
	if (listed && notes.length === 0) setListed(false);

	const tripOf = (note: OfflineNote) => noteTrip(note, trips, current);

	function confirm(note: OfflineNote, toList?: () => void) {
		const trip = tripOf(note);
		if (trip) router.push(newTripExpenseHref(trip, note.id));
		else openNotedMovement({ note, forget: () => removeOfflineNotes(account, [note.id]), toList });
	}

	async function backToList() {
		closeTransactionModal();
		await beforeNextPanel();
		setListed(true);
	}

	async function pick(note: OfflineNote) {
		setListed(false);
		await (tripOf(note) ? whenModalEntryGone() : beforeNextPanel());
		confirm(note, () => void backToList());
	}

	if (notes.length === 0) return null;
	const [first] = notes;
	return (
		// A 16 dal chip del conto e 12 dalla card che segue, che di suo ne lascia 24.
		<div className="mt-4 -mb-3">
			<StoneGroup>
				<CommandRow
					icon={<NotebookPen size={22} strokeWidth={1.5} />}
					label={plural(t.trips.offline.toConfirm, notes.length, locale)}
					subtitle={plural(t.trips.offline.toConfirmHint, notes.length, locale)}
					trailing="page"
					onClick={() => (notes.length > 1 ? setListed(true) : confirm(first))}
				/>
			</StoneGroup>
			{listed && (
				<NotedSheet
					notes={notes}
					inTrip={trips.length > 0 ? (note) => tripOf(note) !== null : undefined}
					onPick={(note) => void pick(note)}
					onClose={() => setListed(false)}
				/>
			)}
		</div>
	);
}
