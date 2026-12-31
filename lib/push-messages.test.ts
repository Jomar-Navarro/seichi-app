import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n/dictionaries/en";
import { it as italian } from "@/lib/i18n/dictionaries/it";
import { pushMessage } from "@/lib/push-messages";

describe("pushMessage", () => {
	it("un rinnovo, nelle due lingue", () => {
		const facts = { name: "Palestra", frequency: "mensile" };
		expect(pushMessage("renewal", facts, "id-1", italian, "it")).toEqual({
			title: "Domani si rinnova Palestra",
			body: "Abbonamento mensile",
			url: "/impostazioni/ricorrenti",
			tag: "id-1",
		});
		expect(pushMessage("renewal", facts, "id-1", en, "en")?.title).toBe("Palestra renews tomorrow");
	});

	it("senza nome o con una cadenza che non conosce, la frase resta intera", () => {
		const m = pushMessage("renewal", { name: null, frequency: "bimestrale" }, "x", italian, "it");
		expect(m?.title).toBe("Domani si rinnova un abbonamento");
		expect(m?.body).toBeUndefined();
	});

	it("un tipo di domani non si inventa", () => {
		expect(pushMessage("regalo", {}, "x", italian, "it")).toBeNull();
	});

	const cambio = { title: "Fare il cambio", person: null, trip: "Giappone", date: "2027-01-08", time: null, day: "2027-01-07", url: "/viaggi/v/promemoria?riga=r" };
	it("una cosa da ricordare, contata dal giorno in cui arriva", () => {
		expect(pushMessage("trip_task", cambio, "id-1", italian, "it")).toEqual({
			title: "Fare il cambio",
			body: "Domani · Giappone",
			url: "/viaggi/v/promemoria?riga=r",
			tag: "id-1",
		});
		const body = (facts: object) => pushMessage("trip_task", { ...cambio, ...facts }, "x", italian, "it")?.body;
		expect(body({ day: "2027-01-08", time: "18:30" })).toBe("Oggi alle 18:30 · Giappone");
		expect(body({ day: "2027-01-01" })).toBe("Venerdì 8 gennaio · Giappone");
		expect(pushMessage("trip_task", { ...cambio, time: "18:30" }, "x", en, "en")?.body).toBe("Tomorrow at 18:30 · Giappone");
	});

	it("un regalo dice per chi è", () => {
		expect(pushMessage("trip_task", { ...cambio, title: "Tè verde", person: "Marco" }, "x", italian, "it")?.title).toBe("Tè verde per Marco");
	});

	it("un elenco di regali conta ciò che manca", () => {
		const gifts = (count: number, titles: string[], leg = "ritorno") =>
			pushMessage("trip_gifts", { leg, count, titles, trip: "Giappone", url: "/viaggi/v/promemoria?elenco=" + leg }, "x", italian, "it");
		expect(gifts(1, ["Tè verde"])).toMatchObject({ title: "Hai ancora 1 regalo da riportare", body: "Tè verde" });
		expect(gifts(3, ["Tè verde", "Kit Kat", "Bacchette"], "andata")).toMatchObject({ title: "Hai ancora 3 regali da portare", body: "Tè verde, Kit Kat, Bacchette" });
		expect(gifts(4, ["Tè verde", "Kit Kat", "Bacchette"])?.body).toBe("Tè verde, Kit Kat e altri 2");
	});

	it("avvisati prima, un elenco dice per quando", () => {
		const body = (day: string, time: string | null = null) =>
			pushMessage("trip_gifts", { leg: "andata", count: 1, titles: ["Olio"], date: "2027-01-10", time, day }, "x", italian, "it")?.body;
		expect(body("2027-01-10", "09:00")).toBe("Olio");
		expect(body("2027-01-09")).toBe("Domani · Olio");
		expect(body("2027-01-08", "10:00")).toBe("Domenica 10 gennaio alle 10:00 · Olio");
	});
});
