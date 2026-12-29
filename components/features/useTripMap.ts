"use client";

import { useState } from "react";
import { useWide } from "@/components/UI/WideOnly";
import type { MapStatus } from "./useMapGround";

/** Dove si è nella mappa (#378): in tutto il viaggio, o in una città coi suoi posti. */
interface Place {
	/** L'id della tappa; `null` è tutto il viaggio. */
	stop: string | null;
	/** Il giorno di cui si guarda la strada; `null` sono tutti. */
	day: string | null;
	/** Ci si è entrati dal viaggio, e un passo indietro ci riporta. */
	above: boolean;
	/** Ci si è entrati muovendo la mappa: è già dove la vuole chi guarda. */
	loose: boolean;
}

/** I posti di cui si cerca il punto, uno alla volta. */
export interface Hunt {
	ids: readonly string[];
	i: number;
	/** La mappa si vedeva già: finito, si torna lì. */
	inside: boolean;
	/** Cambia a ogni ricerca: due volte lo stesso posto sono due ricerche. */
	n: number;
}

/**
 * Lo stato della mappa, che l'elenco accanto deve sapere: che cosa si guarda, e se c'è una mappa su cui
 * guardarlo. `onMap`: c'è almeno un punto da mostrare. `home`: la città della pagina, `null` in quella delle tappe.
 */
export function useTripMap(onMap: boolean, home: string | null = null) {
	const wide = useWide(false);
	const [status, setStatus] = useState<MapStatus>("waiting");
	const [chosen, setChosen] = useState<string | null>(null);
	const [asked, setAsked] = useState(0);
	const [full, setFull] = useState(false);
	const [kinds, setKinds] = useState(false);
	const [tilted, setTilted] = useState(false);
	const start: Place = { stop: home, day: null, above: false, loose: false };
	const [place, setPlace] = useState(start);
	const [backs, setBacks] = useState(0);
	const [hunt, setHunt] = useState<Hunt | null>(null);
	const [hunts, setHunts] = useState(0);
	/** La mappa c'è: anche senza un punto da mostrare, mentre se ne cerca uno. */
	const present = onMap || full || hunt !== null;

	// Lo schermo intero può finire senza che nessuno lo chiuda: la finestra si allarga, o se ne va
	// l'ultimo punto. Segnato ancora aperto, si riaprirebbe da solo.
	const [before, setBefore] = useState({ wide, onMap, present });
	if (before.wide !== wide || before.onMap !== onMap || before.present !== present) {
		setBefore({ wide, onMap, present });
		if (before.wide !== wide || (!onMap && !hunt)) {
			setFull(false);
			setKinds(false);
			setTilted(false);
			setHunt(null);
			setPlace(start);
			if (!wide || !onMap) setChosen(null);
		}
		if (!present) setStatus("waiting");
	}

	/** Chi chiede di guardare qualcosa: la mappa ci va, anche se è ciò che guardava prima e intanto è andata altrove. */
	const go = (next: { chosen: string | null; place?: Place; hunt?: Hunt | null }) => {
		setKinds(false);
		setChosen(next.chosen);
		if (next.place) setPlace(next.place);
		setHunt(next.hunt ?? null);
		setAsked((n) => n + 1);
	};
	/** In una città: da un'altra, o dal viaggio, ci si entra. */
	const inside = (stop: string, day: string | null): Place => ({ stop, day, above: place.above || place.stop !== stop, loose: false });

	const alive = status === "waiting" || status === "ready";
	return {
		present,
		status,
		/** Al suo posto c'è l'avviso. */
		broken: !alive,
		setStatus(next: MapStatus) {
			setStatus(next);
			if (next !== "ready") setTilted(false);
		},
		/** Una tappa, un volo, un posto da vedere, o niente. */
		choose: (id: string | null) => go({ chosen: id }),
		/** Cresce a ogni scelta. */
		asked,
		/** Si apre, e si riapre, sempre piatta (D30), e su ciò che la card mostrava: in viaggio, sulla strada di oggi. */
		open(day: string | null = null) {
			setPlace({ ...start, day });
			setTilted(false);
			setFull(true);
		},
		close() {
			go({ chosen: null, place: start });
			setTilted(false);
			setFull(false);
		},
		/** Un posto della città di questa pagina: sul telefono la mappa si apre. */
		see(id: string) {
			go({ chosen: id, place: start });
			if (!wide) setFull(true);
		},
		place,
		enter: (stop: string, day: string | null) => go({ chosen: null, place: inside(stop, day) }),
		pickDay: (day: string | null) => go({ chosen: null, place: { ...place, day, loose: false } }),
		/** Tutto il viaggio, com'è in quella delle tappe. */
		showTrip: () => go({ chosen: null, place: { ...start, stop: null } }),
		/** Un passo indietro, dalla città al viaggio. */
		leaveCity() {
			go({ chosen: null, place: { ...start, stop: null } });
			setBacks((n) => n + 1);
		},
		/** Cresce a ogni passo indietro dalla città. */
		backs,
		/** Muovendo la mappa si è arrivati in una città, o se n'è usciti: cambia ciò che si legge, non ciò che si vede. */
		wander(stop: string | null) {
			// La città della pagina non si cambia sotto il dito: sotto c'è il suo elenco.
			if (stop === place.stop || (place.stop !== null && !place.above)) return;
			setPlace({ stop, day: null, above: stop !== null, loose: true });
		},
		hunt,
		/** Si cerca il punto di questi posti, tutti di una città. */
		seek(ids: readonly string[], stop: string) {
			if (ids.length === 0) return;
			go({ chosen, place: place.stop === stop ? place : inside(stop, null), hunt: { ids, i: 0, inside: full || (wide && onMap), n: hunts } });
			setHunts((n) => n + 1);
			if (!wide && !full) {
				setTilted(false);
				setFull(true);
			}
		},
		/** Il prossimo da cercare. Finiti, si guarda ciò che si è trovato: il posto se era uno solo, o la sua città. */
		seekNext(placed: boolean) {
			if (!hunt) return;
			if (hunt.i + 1 < hunt.ids.length) return setHunt({ ...hunt, i: hunt.i + 1 });
			go({ chosen: placed && hunt.ids.length === 1 ? hunt.ids[0] : null, place: { ...place, loose: false } });
		},
		seekEnd: () => go({ chosen }),
		/** Il 3D è acceso. */
		tilted,
		setTilted,
		/** Il pannello mostra i tipi di mappa. */
		kinds,
		setKinds,
		/** Sul computer la mappa si usa dov'è, sul telefono a tutto schermo. */
		wide,
		full,
		/** Si sceglie solo dove la mappa si usa. */
		chosen: full || (wide && alive) ? chosen : null,
		/** L'elenco sceglie sulla mappa invece di aprire il pannello. */
		picks: wide && alive,
	};
}
export type TripMapState = ReturnType<typeof useTripMap>;
