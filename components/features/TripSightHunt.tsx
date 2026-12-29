"use client";

import { Search, X } from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";
import { announce } from "@/components/UI/Announcer";
import Button from "@/components/UI/Button";
import TextAction from "@/components/UI/TextAction";
import { MAP_CHROME_ATTR, MAP_OVER_ATTR } from "@/components/UI/trip-map-stage";
import { logClientError } from "@/lib/client-errors";
import { fill, plural } from "@/lib/i18n/format";
import { searchSights, type FoundSight } from "@/lib/sight-search";
import type { SightPoint, TripSight } from "@/lib/trip-sights";
import { useI18n } from "./I18nProvider";
import { SIGHT_PRESS } from "./TripSightPieces";
import type { Hunt } from "./useTripMap";

const NONE: FoundSight[] = [];

/**
 * Si cerca dove sta un posto (#378): il suo nome parte da solo, e il punto lo sceglie la persona fra
 * quelli trovati. Dopo, si cerca con Invio o con un tocco. ⚠️ Mai mentre si scrive: è la condizione di
 * chi dà il servizio (`lib/sight-search.ts`).
 */
export function useSightSearch(hunt: Hunt | null, target: TripSight | undefined, city: SightPoint | null) {
	const { t, locale } = useI18n();
	const words = t.trips.sights.map;
	/** Quale posto di quale ricerca. */
	const key = hunt && target && city ? `${hunt.n}-${hunt.i}` : null;
	const [typed, setTyped] = useState<{ key: string; query: string; turn: number } | null>(null);
	const { query, turn } = typed?.key === key ? typed : { query: target?.name ?? "", turn: 0 };
	const [answer, setAnswer] = useState<{ key: string; turn: number; rows: FoundSight[] | null; pick: number } | null>(null);
	const [latitude, longitude] = [city?.latitude ?? 0, city?.longitude ?? 0];
	// ⚠️ Mai fra le dipendenze della ricerca: ogni action riporta il dizionario come oggetto nuovo, e messo un punto
	// il posto dopo si chiedeva due volte.
	const latest = useRef(words);
	useEffect(() => {
		latest.current = words;
	});

	useEffect(() => {
		if (key === null) return;
		const asked = new AbortController();
		searchSights(query, { latitude, longitude }, locale, asked.signal).then(
			(rows) => {
				if (asked.signal.aborted) return;
				setAnswer({ key, turn, rows, pick: 0 });
				const words = latest.current;
				announce(rows.length === 0 ? words.nothing : fill(plural(words.found, rows.length, locale), { name: rows[0].name }));
			},
			(error: unknown) => {
				if (asked.signal.aborted) return;
				logClientError("[posto sulla mappa] ricerca:", error);
				setAnswer({ key, turn, rows: null, pick: 0 });
				announce(latest.current.failed);
			},
		);
		return () => asked.abort();
	}, [key, query, turn, latitude, longitude, locale]);

	const got = answer && answer.key === key && answer.turn === turn ? answer : null;
	const search = (next: string) => {
		const text = next.trim();
		// Due volte Invio mentre si aspetta: la prima richiesta sta già arrivando.
		if (key !== null && text && !(got === null && text === query)) setTyped({ key, query: text, turn: turn + 1 });
	};
	return {
		key,
		query,
		state: got === null ? ("searching" as const) : got.rows === null ? ("failed" as const) : ("found" as const),
		rows: got?.rows ?? NONE,
		pick: got?.pick ?? 0,
		setPick: (pick: number) => setAnswer((prev) => prev && { ...prev, pick }),
		/** Non è ancora arrivata nessuna risposta. */
		fresh: hunt?.i === 0 && turn === 0 && got === null,
		search,
		again: () => search(query),
	};
}
export type SightSearch = ReturnType<typeof useSightSearch>;

/** Il campo: sopra la mappa sul telefono, nel pannello sul computer, dove si chiude da lì. */
export function HuntField({
	search,
	hunt,
	field,
	onClose,
	className,
}: {
	search: SightSearch;
	hunt: Hunt;
	/** Ci torna chi cerca un altro nome. */
	field: RefObject<HTMLInputElement | null>;
	onClose?: () => void;
	className: string;
}) {
	const { t } = useI18n();
	const words = t.trips.sights.map;
	const total = hunt.ids.length;
	return (
		<form
			key={search.key}
			role="search"
			{...(onClose ? {} : { [MAP_CHROME_ATTR]: "", [MAP_OVER_ATTR]: "" })}
			onSubmit={(event) => {
				event.preventDefault();
				search.search(field.current?.value ?? "");
				// La tastiera del telefono scende, e chi usa quella vera resta sulla mappa.
				event.currentTarget.parentElement?.closest<HTMLElement>("[tabindex='-1']")?.focus({ preventScroll: true });
			}}
			className={`h-12 flex items-center gap-2.5 rounded-full pl-3.5 ${onClose ? "pr-1 field-ring" : "pr-4 surface-float focus-within:shadow-[var(--shadow-float),inset_0_0_0_1.5px_var(--text-primary)]"} ${className}`}
		>
			<Search size={20} strokeWidth={1.75} aria-hidden className="shrink-0 text-muted" />
			<input
				ref={field}
				type="search"
				enterKeyHint="search"
				autoComplete="off"
				autoCorrect="off"
				spellCheck={false}
				aria-label={words.search}
				defaultValue={search.query}
				className="flex-1 min-w-0 h-full bg-transparent text-body font-medium text-foreground outline-none appearance-none [&::-webkit-search-cancel-button]:hidden"
			/>
			{total > 1 && <span className="shrink-0 text-note text-muted tabular-nums">{fill(words.of, { n: hunt.i + 1, total })}</span>}
			{onClose && (
				<button
					type="button"
					onClick={onClose}
					aria-label={t.common.close}
					className="w-11 h-11 shrink-0 flex items-center justify-center rounded-full text-foreground cursor-pointer press-small active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
				>
					<X size={20} strokeWidth={1.75} />
				</button>
			)}
		</form>
	);
}

/** Ciò che si è trovato, e il posto che ne prende il punto. */
export function HuntPanel({
	search,
	hunt,
	field,
	onPut,
	onSkip,
}: {
	search: SightSearch;
	hunt: Hunt;
	field: RefObject<HTMLInputElement | null>;
	onPut: (row: FoundSight) => void;
	onSkip: () => void;
}) {
	const { t } = useI18n();
	const words = t.trips.sights.map;
	const { state, rows, pick } = search;
	if (state === "searching") return <p className="min-h-30 flex items-center text-body text-muted wrap-break-word">{fill(words.searching, { query: search.query })}</p>;

	const foot = (action: { label: string; run: () => void }) => (
		<div className="mt-4 flex items-center">
			{hunt.ids.length > 1 && (
				<TextAction size="body" onClick={onSkip} className="min-h-13 pr-3">
					{words.skip}
				</TextAction>
			)}
			<Button onClick={action.run} className="flex-1">
				{action.label}
			</Button>
		</div>
	);
	if (rows.length === 0) {
		const failed = state === "failed";
		return (
			<>
				<h2 className="text-section">{failed ? words.failed : words.nothing}</h2>
				<p className="text-note text-muted">{failed ? words.failedHint : words.nothingHint}</p>
				{foot(failed ? { label: t.common.retry, run: search.again } : { label: words.retype, run: () => retype(field) })}
			</>
		);
	}
	return (
		<>
			<div role="group" aria-label={words.which} className="-mx-2 -mt-2 max-h-59 overflow-y-auto overscroll-contain scrollbar-none">
				{rows.map((row, i) => {
					const chosen = i === pick;
					const note = [row.kind && words.kinds[row.kind], row.area].filter(Boolean).join(" · ");
					return (
						<button
							key={i}
							type="button"
							aria-pressed={chosen}
							onClick={() => search.setPick(i)}
							className={`w-full min-h-14 p-2 flex items-center gap-3.5 rounded-inner text-left text-foreground ${SIGHT_PRESS} ${chosen ? "bg-selected [--text-muted:var(--text-secondary)]" : ""}`}
						>
							{/* Lo stesso segno della mappa. */}
							<span
								aria-hidden
								className={`w-3.75 h-3.75 mx-0.75 shrink-0 rounded-full transition-[scale] duration-200 motion-reduce:transition-none ${chosen ? "bg-foreground scale-130" : "text-muted shadow-[inset_0_0_0_2.5px_currentColor]"}`}
							/>
							<span className="flex-1 min-w-0">
								<span className="block text-body font-medium wrap-break-word">{row.name}</span>
								{note && <span className="block text-note text-muted wrap-break-word">{note}</span>}
							</span>
						</button>
					);
				})}
			</div>
			{foot({ label: words.put, run: () => onPut(rows[pick]) })}
		</>
	);
}

function retype(field: RefObject<HTMLInputElement | null>) {
	field.current?.focus();
	field.current?.select();
}
