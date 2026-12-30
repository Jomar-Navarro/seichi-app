"use client";

import { useRef, useState } from "react";
import type { NewRow } from "@/types";
import { newUuid } from "@/lib/uuid";

/**
 * La riga che un pannello sta per creare: un id per apertura, e se la si è già mandata (#366).
 *
 * La risposta può perdersi dopo la scrittura. Next allora ripete la stessa richiesta da sé, anche
 * ore dopo, e la riga che trova non si tocca: può essere stata corretta altrove. Chi invece tocca
 * di nuovo «Salva» manda ciò che ha davanti, e quello vale.
 *
 * `take()` si chiama a ogni tocco su «Salva», mai mentre si disegna.
 */
export function useNewRow(given?: string) {
	const [id, setId] = useState(() => given ?? newUuid());
	const sent = useRef(false);
	return {
		id,
		take(): NewRow {
			const again = sent.current;
			sent.current = true;
			return { id, again };
		},
		/** Un'altra riga dallo stesso posto: quella di prima è nata, o la si è lasciata perdere. */
		renew() {
			setId(newUuid());
			sent.current = false;
		},
	};
}
