import { Suspense } from "react";
import { WriteOfflineBookmark } from "@/components/features/OfflineBookmark";
import { requireUser } from "@/lib/auth";
import { loadOpenTrips } from "./trips-data";

/**
 * Il segnalibro per annotare una spesa senza rete (#309), nelle pagine che sanno dei viaggi:
 * home, elenco e viaggio. Una lettura leggera, che home ed elenco non aspettano; la home senza
 * viaggi aperti lo sa già, e non la fa (#351).
 */
export default function OpenTripsBookmark() {
	return (
		<Suspense fallback={null}>
			<Bookmark />
		</Suspense>
	);
}

async function Bookmark() {
	const [{ user, currency }, trips] = await Promise.all([requireUser(), loadOpenTrips()]);
	// Una lettura fallita lascia il segnalibro com'è: non dice che i viaggi non ci siano più.
	return user && trips ? <WriteOfflineBookmark account={user.id} home={currency} trips={trips} /> : null;
}
