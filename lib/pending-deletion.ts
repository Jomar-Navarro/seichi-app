import { useMemo, useSyncExternalStore } from "react";

/**
 * L'eliminazione che si può ancora annullare (#164): una riga piccola (un
 * movimento, una regola, una categoria, una ricevuta) sparisce subito dalle
 * liste, e dal server solo allo scadere.
 *
 * Una alla volta: la seconda conferma la prima. Due barre impilate
 * chiederebbero quale delle due si sta annullando.
 *
 * ⚠️ Un id nascosto lo resta anche DOPO l'eliminazione riuscita. Perché: le
 * liste si rileggono un istante più tardi, e nel mezzo la riga ricomparirebbe.
 * Gli id sono uuid e non tornano, quindi non c'è niente da ripulire.
 *
 * Memoria di modulo (`react.md`, Confini 6): la scrivono solo i gesti, nel
 * browser; porta id, mai importi o nomi, e muore con la pagina intera che ogni
 * cambio di account apre.
 */

export const UNDO_MS = 5_000;

export type DeletionKind = "movement" | "rule" | "category" | "receipt";

export interface Deletion {
	kind: DeletionKind;
	id: string;
	/**
	 * L'eliminazione vera. `leaving`: la pagina sta sparendo, e una richiesta
	 * normale morirebbe con lei.
	 */
	run: (leaving: boolean) => Promise<{ error?: string }>;
	/** Annullata: la riga è di nuovo lì, e di solito non c'è altro da fare. */
	onUndo?: () => void;
}

export interface DeletionState {
	/** Ciò che la barra mostra: si può annullare, o non è riuscita. */
	bar: { kind: DeletionKind; id: string; error: string | null } | null;
	hidden: ReadonlySet<string>;
}

export function createDeletions() {
	let state: DeletionState = { bar: null, hidden: new Set() };
	let waiting: Deletion | null = null;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let startedAt = 0;
	let left = 0;
	const running = new Set<Promise<void>>();
	const listeners = new Set<() => void>();

	function set(next: Partial<DeletionState>) {
		state = { ...state, ...next };
		listeners.forEach((l) => l());
	}

	function without(id: string) {
		const hidden = new Set(state.hidden);
		hidden.delete(id);
		return hidden;
	}

	function start(ms: number) {
		clearTimeout(timer);
		left = ms;
		startedAt = Date.now();
		timer = setTimeout(() => confirm(), ms);
	}

	function take(): Deletion | null {
		clearTimeout(timer);
		timer = undefined;
		const d = waiting;
		waiting = null;
		return d;
	}

	function begin(d: Deletion) {
		confirm();
		waiting = d;
		set({ bar: { kind: d.kind, id: d.id, error: null }, hidden: new Set(state.hidden).add(d.id) });
		start(UNDO_MS);
	}

	function undo() {
		const d = take();
		if (!d) return;
		set({ bar: null, hidden: without(d.id) });
		d.onUndo?.();
	}

	/** Elimina davvero, adesso. Senza niente in sospeso non fa niente. */
	function confirm(leaving = false) {
		const d = take();
		if (!d) return;
		set({ bar: null });
		const job = d
			.run(leaving)
			.then(({ error }) => {
				// La riga torna, e si dice perché. Una barra più recente che si può ancora
				// annullare non si copre: la riga tornata si vede da sé.
				if (error) set({ hidden: without(d.id), bar: waiting ? state.bar : { kind: d.kind, id: d.id, error } });
			})
			.finally(() => running.delete(job));
		running.add(job);
	}

	return {
		begin,
		undo,
		confirm,
		/** Il tempo si ferma: il puntatore o la tastiera sono sulla barra. */
		hold() {
			if (!waiting || timer === undefined) return;
			clearTimeout(timer);
			timer = undefined;
			left = Math.max(0, left - (Date.now() - startedAt));
		},
		resume() {
			if (waiting && timer === undefined) start(left);
		},
		/** Chiude la barra di un errore letto. */
		dismiss() {
			if (!waiting) set({ bar: null });
		},
		/**
		 * Prima di uscire o di cambiare account: ciò che è in sospeso va eliminato
		 * con la sessione di chi l'ha chiesto. Non oltre `maxMs`: senza rete
		 * un'action resta in coda, e l'uscita non deve aspettarla.
		 */
		async settle(maxMs = 3_000) {
			confirm(true);
			if (running.size === 0) return;
			await Promise.race([Promise.all(running), new Promise((r) => setTimeout(r, maxMs))]);
		},
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		get: () => state,
	};
}

export const deletions = createDeletions();

const NOTHING: DeletionState = { bar: null, hidden: new Set() };
const onServer = () => NOTHING;

export function useDeletions(): DeletionState {
	return useSyncExternalStore(deletions.subscribe, deletions.get, onServer);
}

/** Le righe senza quelle appena eliminate. Se non ne manca nessuna è lo STESSO array: `useInkDrop` guarda l'identità. */
export function withoutHidden<T extends { id: string }>(rows: T[], hidden: ReadonlySet<string>): T[] {
	return rows.some((r) => hidden.has(r.id)) ? rows.filter((r) => !hidden.has(r.id)) : rows;
}

/** Ogni lista che mostra righe eliminabili con «Annulla» passa da qui. */
export function useVisibleRows<T extends { id: string }>(rows: T[]): T[] {
	const { hidden } = useDeletions();
	return useMemo(() => withoutHidden(rows, hidden), [rows, hidden]);
}
