import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n/dictionaries/en";
import { it as italian } from "@/lib/i18n/dictionaries/it";
import { pushMessage } from "@/lib/push-messages";

describe("pushMessage", () => {
	it("un rinnovo, nelle due lingue", () => {
		const facts = { name: "Palestra", frequency: "mensile" };
		expect(pushMessage("renewal", facts, "id-1", italian)).toEqual({
			title: "Domani si rinnova Palestra",
			body: "Abbonamento mensile",
			url: "/impostazioni/ricorrenti",
			tag: "id-1",
		});
		expect(pushMessage("renewal", facts, "id-1", en)?.title).toBe("Palestra renews tomorrow");
	});

	it("senza nome o con una cadenza che non conosce, la frase resta intera", () => {
		const m = pushMessage("renewal", { name: null, frequency: "bimestrale" }, "x", italian);
		expect(m?.title).toBe("Domani si rinnova un abbonamento");
		expect(m?.body).toBeUndefined();
	});

	it("un tipo di domani non si inventa", () => {
		expect(pushMessage("regalo", {}, "x", italian)).toBeNull();
	});
});
