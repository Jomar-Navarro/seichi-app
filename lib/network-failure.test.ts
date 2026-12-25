import { describe, expect, it } from "vitest";
import { isNetworkFailure, isNetworkFailureMessage } from "./network-failure";

describe("isNetworkFailure", () => {
	it("riconosce i guasti di rete dei tre motori", () => {
		for (const message of [
			"Failed to fetch",
			"NetworkError when attempting to fetch resource.",
			"Load failed",
			"The network connection was lost.",
			"network error",
		]) {
			expect(isNetworkFailure(new TypeError(message))).toBe(true);
		}
	});

	it("non scambia per rete un altro errore", () => {
		// Un difetto del codice è un TypeError anche lui.
		expect(isNetworkFailure(new TypeError("Cannot read properties of undefined (reading 'error')"))).toBe(false);
		// Stesso testo, ma non è un TypeError: non viene dalla rete.
		expect(isNetworkFailure(new Error("Failed to fetch"))).toBe(false);
		// Un'attesa scaduta è un servizio lento, non un dispositivo senza rete.
		expect(isNetworkFailure(new DOMException("The operation timed out.", "TimeoutError"))).toBe(false);
		expect(isNetworkFailure("TypeError: Failed to fetch")).toBe(false);
		expect(isNetworkFailure(undefined)).toBe(false);
	});

	it("legge anche il messaggio già composto", () => {
		expect(isNetworkFailureMessage("TypeError: Load failed")).toBe(true);
		expect(isNetworkFailureMessage("Error: Load failed")).toBe(false);
	});
});
