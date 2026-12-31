import tzLookup from "@photostructure/tz-lookup";

/**
 * Il fuso di un punto sulla mappa (#394), o `null` se il posto non ne ha uno.
 *
 * ⚠️ Solo server: porta con sé 72 KB di confini. E nessuna richiesta: dove si va non esce
 * dall'app. Postgres conosce i fusi ma non i loro confini, e per questo `trip_stops.time_zone` e i
 * due dei voli li scrive l'app.
 */
export function placeZone({ latitude, longitude }: { latitude: number | null; longitude: number | null }): string | null {
	return latitude === null || longitude === null ? null : tzLookup(latitude, longitude);
}

/** Un fuso arrivato da fuori: il database rifiuterebbe uno che non esiste. */
export function isTimeZone(value: unknown): value is string {
	if (typeof value !== "string" || value.length > 64) return false;
	try {
		new Intl.DateTimeFormat("en", { timeZone: value });
		return true;
	} catch {
		return false;
	}
}
