"use client";

import { NotebookPen } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import CommandRow from "@/components/UI/CommandRow";
import { StoneGroup } from "@/components/UI/Surface";
import { beforeNextPanel, whenModalEntryGone } from "@/components/UI/useCloseOnBack";
import { plural } from "@/lib/i18n/format";
import { removeOfflineNotes, type OfflineNote } from "@/lib/offline-notes";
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

	/** Senza un viaggio aperto una sua spesa diventa un movimento: non ha più dove finire. */
	const ofTrip = (note: OfflineNote) => !note.outside && trips.length > 0;

	function openTrip(note: OfflineNote) {
		const trip = trips.find((id) => id === current) ?? trips[0];
		router.push(newTripExpenseHref(trip, note.id));
	}

	function openMovement(note: OfflineNote, toList?: () => void) {
		openNotedMovement({ note, forget: () => removeOfflineNotes(account, [note.id]), toList });
	}

	async function backToList() {
		closeTransactionModal();
		await beforeNextPanel();
		setListed(true);
	}

	async function pick(note: OfflineNote) {
		setListed(false);
		if (ofTrip(note)) {
			await whenModalEntryGone();
			openTrip(note);
		} else {
			await beforeNextPanel();
			openMovement(note, () => void backToList());
		}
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
					onClick={() => (notes.length > 1 ? setListed(true) : ofTrip(first) ? openTrip(first) : openMovement(first))}
				/>
			</StoneGroup>
			{listed && (
				<NotedSheet notes={notes} split={trips.length > 0} onPick={(note) => void pick(note)} onClose={() => setListed(false)} />
			)}
		</div>
	);
}
