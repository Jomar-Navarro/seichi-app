import { UnrecognizedActionError } from "next/dist/client/components/unrecognized-action-error";
import { describe, expect, it, vi } from "vitest";
import {
	getNewVersionCount,
	getServerNewVersionCount,
	noteUnrecognizedAction,
	subscribeNewVersion,
} from "./new-version";

describe("noteUnrecognizedAction (#301)", () => {
	it("un altro errore non è una versione nuova", () => {
		const before = getNewVersionCount();
		const listener = vi.fn();
		const stop = subscribeNewVersion(listener);
		// Il nome da solo non basta: decide Next, con la sua classe.
		const sosia = Object.assign(new Error("Server Action was not found"), { name: "UnrecognizedActionError" });
		expect(noteUnrecognizedAction(["[x] y:", new Error("500"), sosia, { code: "23505" }, null])).toBe(false);
		expect(getNewVersionCount()).toBe(before);
		expect(listener).not.toHaveBeenCalled();
		stop();
	});

	it("conta ogni rifiuto e lo dice a chi ascolta, finché ascolta", () => {
		const before = getNewVersionCount();
		const listener = vi.fn();
		const stop = subscribeNewVersion(listener);
		expect(noteUnrecognizedAction(["[movimento] salvataggio:", new UnrecognizedActionError("x")])).toBe(true);
		expect(noteUnrecognizedAction([new UnrecognizedActionError("x")])).toBe(true);
		expect(getNewVersionCount()).toBe(before + 2);
		expect(listener).toHaveBeenCalledTimes(2);
		stop();
		noteUnrecognizedAction([new UnrecognizedActionError("x")]);
		expect(listener).toHaveBeenCalledTimes(2);
	});

	it("sul server non ce n'è mai", () => {
		expect(getServerNewVersionCount()).toBe(0);
	});
});
