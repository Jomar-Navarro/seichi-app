import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UNDO_MS, createDeletions, withoutHidden, type Deletion } from "./pending-deletion";

const ok = () => vi.fn<Deletion["run"]>(async () => ({}));
const deletion = (id: string, run = ok()) => ({ kind: "movement" as const, id, run });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("l'eliminazione in sospeso", () => {
	it("nasconde subito la riga, ed elimina solo allo scadere", async () => {
		const d = createDeletions();
		const a = deletion("a");
		d.begin(a);
		expect(d.get().hidden.has("a")).toBe(true);
		await vi.advanceTimersByTimeAsync(UNDO_MS - 1);
		expect(a.run).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);
		expect(a.run).toHaveBeenCalledExactlyOnceWith(false);
		expect(d.get().bar).toBeNull();
		// Le liste non si sono ancora rilette: la riga non deve ricomparire.
		expect(d.get().hidden.has("a")).toBe(true);
	});

	it("annullata, la riga torna e non si elimina niente", async () => {
		const d = createDeletions();
		const a = { ...deletion("a"), onUndo: vi.fn() };
		d.begin(a);
		d.undo();
		expect(d.get()).toEqual({ bar: null, hidden: new Set() });
		expect(a.onUndo).toHaveBeenCalledOnce();
		await vi.advanceTimersByTimeAsync(UNDO_MS * 2);
		expect(a.run).not.toHaveBeenCalled();
	});

	it("la seconda conferma la prima, e «Annulla» vale per la seconda", async () => {
		const d = createDeletions();
		const [a, b] = [deletion("a"), deletion("b")];
		d.begin(a);
		d.begin(b);
		expect(a.run).toHaveBeenCalledOnce();
		d.undo();
		await vi.advanceTimersByTimeAsync(UNDO_MS);
		expect(b.run).not.toHaveBeenCalled();
		expect([...d.get().hidden]).toEqual(["a"]);
	});

	it("confermata due volte, parte una volta sola", async () => {
		const d = createDeletions();
		const a = deletion("a");
		d.begin(a);
		d.confirm(true);
		d.confirm();
		await vi.advanceTimersByTimeAsync(UNDO_MS);
		expect(a.run).toHaveBeenCalledExactlyOnceWith(true);
	});

	it("non riuscita, la riga torna e la barra dice il motivo", async () => {
		const d = createDeletions();
		d.begin(deletion("a", vi.fn(async () => ({ error: "no" }))));
		await vi.advanceTimersByTimeAsync(UNDO_MS);
		expect(d.get()).toEqual({ bar: { kind: "movement", id: "a", error: "no" }, hidden: new Set() });
		d.dismiss();
		expect(d.get().bar).toBeNull();
	});

	it("l'errore della prima non copre la barra della seconda, e non si chiude al suo posto", async () => {
		const d = createDeletions();
		d.begin(deletion("a", vi.fn(async () => ({ error: "no" }))));
		d.begin(deletion("b"));
		await vi.advanceTimersByTimeAsync(0);
		expect(d.get().bar).toEqual({ kind: "movement", id: "b", error: null });
		expect([...d.get().hidden]).toEqual(["b"]);
		d.dismiss();
		expect(d.get().bar?.id).toBe("b");
	});

	it("ferma, il tempo non passa; ripresa, riparte da dov'era", async () => {
		const d = createDeletions();
		const a = deletion("a");
		d.begin(a);
		await vi.advanceTimersByTimeAsync(3_000);
		d.hold();
		d.hold();
		await vi.advanceTimersByTimeAsync(60_000);
		expect(a.run).not.toHaveBeenCalled();
		d.resume();
		await vi.advanceTimersByTimeAsync(1_999);
		expect(a.run).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);
		expect(a.run).toHaveBeenCalledOnce();
	});

	it("prima di uscire aspetta l'eliminazione, ma non per sempre", async () => {
		const d = createDeletions();
		let done: () => void = () => {};
		const a = deletion("a", vi.fn(() => new Promise<{ error?: string }>((r) => (done = () => r({})))));
		d.begin(a);
		const left = vi.fn();
		void d.settle(3_000).then(left);
		await vi.advanceTimersByTimeAsync(100);
		expect(a.run).toHaveBeenCalledExactlyOnceWith(true);
		expect(left).not.toHaveBeenCalled();
		done();
		await vi.advanceTimersByTimeAsync(0);
		expect(left).toHaveBeenCalledOnce();

		d.begin(deletion("b", vi.fn(() => new Promise(() => {}))));
		const gaveUp = vi.fn();
		void d.settle(3_000).then(gaveUp);
		await vi.advanceTimersByTimeAsync(3_000);
		expect(gaveUp).toHaveBeenCalledOnce();
	});
});

it("senza righe nascoste l'array resta lo stesso", () => {
	const rows = [{ id: "a" }, { id: "b" }];
	expect(withoutHidden(rows, new Set(["z"]))).toBe(rows);
	expect(withoutHidden(rows, new Set(["a"]))).toEqual([{ id: "b" }]);
});
