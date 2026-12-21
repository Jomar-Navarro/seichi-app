import { describe, expect, it } from "vitest";
import { gateAppliesTo, hasNoCategories, needsOnboarding } from "./onboarding";

describe("needsOnboarding — l'onboarding va fatto? (#294)", () => {
	it("senza valuta, o senza profilo, sì", () => {
		expect(needsOnboarding({ currency: null })).toBe(true);
		expect(needsOnboarding(null)).toBe(true);
	});

	it("con una valuta no, anche se mancano le categorie", () => {
		expect(needsOnboarding({ currency: "EUR" })).toBe(false);
	});
});

describe("hasNoCategories — l'ultimo passo è rimasto a metà?", () => {
	it("solo a zero: una categoria basta a chiudere l'onboarding", () => {
		expect(hasNoCategories(0)).toBe(true);
		expect(hasNoCategories(1)).toBe(false);
	});
});

describe("gateAppliesTo — chi va mandato a /start", () => {
	it.each(["/", "/transazioni", "/conti/abc", "/impostazioni", "/impostazioni/categorie"])("la pagina %s sì", (path) => {
		expect(gateAppliesTo("GET", path)).toBe(true);
	});

	it("una server action mai: è una POST, e un rimando la romperebbe", () => {
		expect(gateAppliesTo("POST", "/")).toBe(false);
		expect(gateAppliesTo("POST", "/impostazioni")).toBe(false);
	});

	it.each(["/start", "/preference", "/category", "/api/errori", "/impostazioni/elimina"])("%s no", (path) => {
		expect(gateAppliesTo("GET", path)).toBe(false);
	});

	it("l'esenzione vale per il segmento, non per le lettere", () => {
		expect(gateAppliesTo("GET", "/categorysomething")).toBe(true);
		expect(gateAppliesTo("GET", "/impostazioni/eliminate")).toBe(true);
	});
});
