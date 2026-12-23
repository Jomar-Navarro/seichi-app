"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteTrip } from "@/app/(main)/viaggi/actions";
import { announce } from "@/components/UI/Announcer";
import Button from "@/components/UI/Button";
import ConfirmActions from "@/components/UI/ConfirmActions";
import { whenModalEntryGone } from "@/components/UI/useCloseOnBack";
import { logClientError } from "@/lib/client-errors";
import { fill, plural } from "@/lib/i18n/format";
import type { Trip } from "@/lib/trips";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "./I18nProvider";

/**
 * La conferma con cui si elimina un viaggio: cosa sparisce, detto prima. Sta nel pannello di
 * modifica e, a viaggio chiuso, nella pagina: chiuso non si modifica, ma si può buttare.
 */
export default function TripDelete({ trip, onCancel, onClose }: { trip: Trip; onCancel: () => void; onClose?: () => void }) {
	const { t, locale } = useI18n();
	const router = useRouter();
	const notifyTransactionSaved = useUIStore((s) => s.notifyTransactionSaved);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function handleDelete() {
		setLoading(true);
		setError(null);
		try {
			const result = await deleteTrip(trip.id);
			if (result.error) {
				setError(result.error);
				return;
			}
			// I suoi movimenti sono spariti: la lista ricordata di Movimenti va riletta (#148).
			notifyTransactionSaved();
			announce(t.trips.announce.tripDeleted);
			onClose?.();
			await whenModalEntryGone();
			router.replace("/viaggi");
		} catch (e) {
			logClientError("[viaggio] elimina:", e);
			setError(t.trips.errors.deleteFailed);
		} finally {
			setLoading(false);
		}
	}

	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-col gap-1">
				<p className="text-body font-medium">{fill(t.trips.form.deleteQuestion, { name: trip.name })}</p>
				<p className="text-note text-muted">
					{trip.expenses.length === 0
						? t.trips.form.deleteEmpty
						: plural(t.trips.form.deleteImpact, trip.expenses.length, locale)}
				</p>
			</div>
			{error && (
				<p role="alert" className="text-note text-aka-ink">
					{error}
				</p>
			)}
			<ConfirmActions>
				<Button variant="secondary" onClick={onCancel} disabled={loading} className="flex-1">
					{t.common.cancel}
				</Button>
				<Button variant="danger" onClick={handleDelete} disabled={loading} className="flex-1 whitespace-nowrap">
					{loading ? t.common.deleting : t.trips.form.delete}
				</Button>
			</ConfirmActions>
		</div>
	);
}
