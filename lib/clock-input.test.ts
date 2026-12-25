import { describe, expect, it } from "vitest";
import { finishTime, parseTime, typeTime } from "./clock-input";

/** Il campo dopo ogni lettera, come succede scrivendo. */
const typing = (keys: string) => [...keys].reduce<string[]>((seen, key) => [...seen, typeTime((seen.at(-1) ?? "") + key)], []);

describe("typeTime", () => {
	it("solo cifre: i due punti arrivano da sé", () => {
		expect(typing("1050")).toEqual(["1", "10", "10:5", "10:50"]);
		expect(typing("0930")).toEqual(["0", "09", "09:3", "09:30"]);
		expect(typing("2359").at(-1)).toBe("23:59");
	});

	it("un'ora di una cifra, quando con la seconda non lo sarebbe più", () => {
		expect(typing("930")).toEqual(["9", "9:3", "9:30"]);
		expect(typing("245").at(-1)).toBe("2:45");
	});

	it("i due punti di chi li scrive decidono, col segno che ha", () => {
		expect(typing("1:30")).toEqual(["1", "1:", "1:3", "1:30"]);
		for (const text of ["10.50", "10,50", "10 50", "10h50", "10:50:00"]) expect(typeTime(text)).toBe("10:50");
	});

	it("una quinta cifra non entra, e tornando indietro si cancella tutto", () => {
		expect(typeTime("10:501")).toBe("10:50");
		expect(["10:5", "10:", "10", "1", ""].map(typeTime)).toEqual(["10:5", "10:", "10", "1", ""]);
		expect(typeTime("alle")).toBe("");
	});
});

describe("parseTime e finishTime", () => {
	it("un'ora intera, con lo zero davanti", () => {
		expect(parseTime("10:50")).toBe("10:50");
		expect(parseTime("9:30")).toBe("09:30");
		expect(parseTime("0:05")).toBe("00:05");
	});

	it("a metà, o che non esiste, non è un'ora", () => {
		for (const text of ["", "9", "10:", "10:5", "24:00", "10:60"]) expect(parseTime(text), text).toBeNull();
		for (const text of ["", "10:5", "24", "24:00", "10:60"]) expect(finishTime(text), text).toBeNull();
	});

	it("finito di scrivere, l'ora e basta è quell'ora in punto", () => {
		expect(finishTime("9")).toBe("09:00");
		expect(finishTime("17:")).toBe("17:00");
		expect(finishTime("9:30")).toBe("09:30");
	});
});
