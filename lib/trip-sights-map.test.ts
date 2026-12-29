import { describe, expect, it } from "vitest";
import { fitRoute, lngLat, mercator, toScreen } from "./trip-map";
import { wholeEye } from "./trip-map-depth";
import type { TripSight } from "./trip-sights";
import { cityAt, citiesOn, dayRoad, earlier, firstDay, missingSights, nearness, placedSights, sameFrame, SIGHT_ZOOM, spotNear } from "./trip-sights-map";

/* I posti sulla mappa (#378), a Tokyo dal 3 all'8. */
const sight = (id: string, day: string | null, point: [number, number] | null = null): TripSight => ({
	id,
	stop_id: "tokyo",
	name: id,
	day: day && `2026-11-${day}`,
	visit_time: null,
	notes: null,
	seen: false,
	latitude: point?.[0] ?? null,
	longitude: point?.[1] ?? null,
});
const STOP = { start_date: "2026-11-03", end_date: "2026-11-08" };
const SIGHTS = [sight("ueno", "05"), sight("torre", null), sight("ghibli", "04", [35.69625, 139.57045]), sight("asakusa", "04"), sight("shibuya", "05", [35.66371, 139.69769])];

describe("chi è sulla mappa", () => {
	it("e chi manca, prima quelli da decidere e poi giorno per giorno", () => {
		expect(placedSights(SIGHTS).map(({ id }) => id)).toEqual(["ghibli", "shibuya"]);
		expect(missingSights(STOP, SIGHTS).map(({ id }) => id)).toEqual(["torre", "asakusa", "ueno"]);
	});

	it("un posto sta nella copia del mondo della sua città", () => {
		const auckland = mercator(-36.85, 174.76);
		const far = { ...auckland, x: auckland.x - 1 };
		expect(spotNear({ latitude: -36.8, longitude: 174.8 }, far).x).toBeCloseTo(far.x, 2);
		const spot = spotNear({ latitude: 35.69625, longitude: 139.57045 }, mercator(35.6895, 139.69171));
		const [longitude, latitude] = lngLat(spot);
		expect(longitude).toBeCloseTo(139.57045, 6);
		expect(latitude).toBeCloseTo(35.69625, 6);
	});
});

describe("le città della mappa", () => {
	const at = mercator(35.6895, 139.69171);
	const stopAt = (id: string, n: number | null) => ({ id, n, place: id, days: "", at });
	it("sono le tappe, senza gli aeroporti dei voli", () => {
		expect(citiesOn({ stops: [stopAt("kyoto", 1), stopAt("narita", null)] }, []).map(({ id }) => id)).toEqual(["kyoto"]);
		expect(citiesOn({ stops: [stopAt("tokyo", 1)] }, SIGHTS)).toEqual([{ id: "tokyo", at }]);
	});
	it("una tappa rimasta senza punto sta dove sta il primo dei suoi posti", () => {
		expect(citiesOn({ stops: [stopAt("kyoto", 1)] }, SIGHTS)).toEqual([
			{ id: "kyoto", at },
			{ id: "tokyo", at: mercator(35.69625, 139.57045) },
		]);
	});
	it("si comincia da oggi, solo se oggi c'è qualcosa sulla mappa di quella città", () => {
		expect(firstDay(SIGHTS, "tokyo", "2026-11-04")).toBe("2026-11-04");
		expect(firstDay(SIGHTS, "tokyo", "2026-11-06")).toBeNull();
		expect(firstDay([sight("asakusa", "04")], "tokyo", "2026-11-04")).toBeNull();
		expect(firstDay(SIGHTS, "kyoto", "2026-11-04")).toBeNull();
	});
});

describe("la mappa mossa a mano", () => {
	const at = (latitude: number, longitude: number) => mercator(latitude, longitude);
	const CITIES = [
		{ id: "kyoto", at: at(35.021, 135.754) },
		{ id: "nara", at: at(34.685, 135.805) },
	];

	it("i numeri e i posti si danno il cambio, e ai capi ce n'è uno solo", () => {
		expect([5, 8.2, 8.7, 9.2, 14].map((zoom) => Number(nearness(zoom).toFixed(2)))).toEqual([0, 0, 0.5, 1, 1]);
		// I posti di una città sparsa si vedono anche da dove li si inquadra, e più vicino niente cambia.
		expect([6.9, 7.55, 9.2, 14].map((zoom) => nearness(zoom + earlier(zoom)))).toEqual([1, 1, 1, 1]);
		expect(earlier(14)).toBe(0);
	});

	it("da vicino si è nella città più vicina, da lontano nel viaggio", () => {
		expect(cityAt(11, at(35.0, 135.76), CITIES, null)).toBe("kyoto");
		expect(cityAt(11, at(34.7, 135.8), CITIES, null)).toBe("nara");
		expect(cityAt(7, at(35.0, 135.76), CITIES, "kyoto")).toBeNull();
		expect(cityAt(11, at(36.5, 138), CITIES, null)).toBeUndefined();
	});

	it("a metà strada, e finché la si ha accanto, resta quella di prima", () => {
		expect(cityAt(8.8, at(35.0, 135.76), CITIES, "kyoto")).toBeUndefined();
		// Più vicino a Nara, ma ancora a Kyoto: cambiare a ogni passo farebbe saltare il pannello.
		expect(cityAt(11, at(34.8, 135.79), CITIES, "kyoto")).toBe("kyoto");
	});
});

describe("ciò che si inquadra", () => {
	const size = { width: 414, height: 800 };
	const inset = { top: 92, right: 80, bottom: 300, left: 48 };
	const spots = [mercator(35.69625, 139.57045), mercator(35.71453, 139.79674)].map((at) => ({ at }));
	const inside = ({ x, y }: { x: number; y: number }) => x >= inset.left - 1 && x <= size.width - inset.right + 1 && y >= inset.top - 1 && y <= size.height - inset.bottom + 1;

	it("tutti i posti stanno sopra il pannello, più vicino del viaggio intero", () => {
		const camera = fitRoute({ stops: spots, legs: [] }, size, inset, SIGHT_ZOOM);
		expect(camera.zoom).toBeGreaterThan(9);
		expect(spots.map(({ at }) => toScreen(at, camera, size)).every(inside)).toBe(true);
	});

	it("uno solo si guarda fin dove si è detto, anche inclinati", () => {
		expect(fitRoute({ stops: spots.slice(0, 1), legs: [] }, size, inset, SIGHT_ZOOM).zoom).toBe(SIGHT_ZOOM);
		expect(wholeEye({ stops: spots.slice(0, 1), legs: [] }, size, inset, { closest: SIGHT_ZOOM }).zoom).toBeCloseTo(SIGHT_ZOOM, 6);
	});

	it("la stessa inquadratura non si rifà", () => {
		const frame = () => ({ points: spots.map(({ at }) => ({ ...at })), closest: 14 });
		expect(sameFrame(frame(), frame())).toBe(true);
		expect(sameFrame(frame(), { ...frame(), closest: 11 })).toBe(false);
		expect(sameFrame(frame(), { points: [spots[0].at], closest: 14 })).toBe(false);
		expect(sameFrame(frame(), null)).toBe(false);
		expect(sameFrame(null, null)).toBe(true);
	});
});

it("la strada di un giorno va da un posto al prossimo, e con uno solo non c'è", () => {
	const points = [
		{ x: 0, y: 0 },
		{ x: 1, y: 0 },
		{ x: 1, y: 1 },
	];
	const road = dayRoad(points);
	expect(road.map(({ from, to, start, end }) => [from, to, start, end])).toEqual([
		[0, 1, points[0], points[1]],
		[1, 2, points[1], points[2]],
	]);
	expect(road[0].bend).toEqual({ x: 0.5, y: -0.12 });
	expect(dayRoad(points.slice(0, 1))).toEqual([]);
});
