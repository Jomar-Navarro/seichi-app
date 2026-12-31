import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n/dictionaries/en";
import { it as italian } from "@/lib/i18n/dictionaries/it";
import { giftsNotice, taskNotice, taskPush } from "./trip-alert-words";

/* Sul telefono: `lib/push-messages.test.ts`. Qui la campanella, che si legge anche settimane dopo (#394). */
const words = { t: italian, locale: "it" } as const;
const task = { title: "Tè verde", person: "Marco", trip: "Giappone", date: "2027-01-08", time: "18:30", day: "2027-01-07" };

describe("nella campanella", () => {
	it("il giorno è scritto, mai «domani»", () => {
		expect(taskNotice(task, words)).toEqual({ title: "Tè verde per Marco", body: "8 gennaio, 18:30 · Giappone" });
		expect(taskNotice({ ...task, time: null, person: null }, { t: en, locale: "en" })).toEqual({ title: "Tè verde", body: "8 January · Giappone" });
	});
	it("un elenco non dice «ti manca», che dopo sarebbe falso", () => {
		const gifts = { leg: "ritorno", count: 1, titles: ["Tè verde"], trip: "Giappone" };
		expect(giftsNotice(gifts, words)).toEqual({ title: "1 regalo da riportare", body: "Tè verde · Giappone" });
		expect(giftsNotice({ ...gifts, leg: "andata", count: 2, titles: ["Olio", "Caffè"] }, words).title).toBe("2 regali da portare");
	});
	it("un fatto che manca accorcia la frase, non la rompe", () => {
		expect(taskNotice({}, words)).toEqual({ title: "", body: "" });
		expect(taskPush({ title: "Olio", date: "2027-01-08" }, words)).toEqual({ title: "Olio", body: "Venerdì 8 gennaio" });
	});
});
