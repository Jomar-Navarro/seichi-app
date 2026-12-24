import type { Point } from "@/lib/stops-motion";
import type { Camera, Inset, Leg, Route, Size } from "@/lib/trip-map";

/**
 * La mappa inclinata (#320; scheda `docs/design/schede/viaggi-movimento.md` § 5), la parte che si
 * calcola: da dove si guarda, come si segue un mezzo, il globo che si avvicina, la strada a puntini, le
 * facce del treno e dell'aereo. Senza DOM e senza la libreria della mappa.
 *
 * Il globo è una sfera vista da una camera, con gli stessi numeri della libreria. Qui serve per ciò che
 * sta in aria, che la libreria non sa proiettare, e per ciò che il globo nasconde: dove cade un punto a
 * terra lo dice lei (`MapGl.project`), che conosce il rilievo.
 */

/** Da dove si guarda la mappa inclinata. Il punto guardato è `x, y`, come in ogni `Camera`. */
export interface Eye extends Camera {
	/** Quanto è inclinata, in gradi: 0 è dall'alto. */
	pitch: number;
	/** La direzione che sta in alto, in gradi da nord verso est. */
	bearing: number;
	/** Dove cade a schermo il punto guardato, dal centro della mappa, in pixel: un pannello copre il resto. */
	dx: number;
	dy: number;
}

export const isEye = (camera: Camera): camera is Eye => "pitch" in camera;

/** Un punto a schermo. `visible` è falso dietro il globo, o alle spalle di chi guarda. */
export interface Seen extends Point {
	visible: boolean;
}

/** Un movimento della camera: quanto dura, e da dove si guarda dopo tanti millisecondi. */
export interface EyeMove {
	ms: number;
	eye: (elapsed: number) => Eye;
}

/** Il mezzo a un certo istante. */
export interface Vehicle {
	/** Il punto della tratta: 0 alla sua partenza, 1 alla fine, anche quando la si percorre al contrario. */
	t: number;
	/** Quanta strada ha fatto, da 0 a 1. */
	done: number;
	/** Dove è girato, in gradi da nord verso est. */
	heading: number;
	/** A che quota vola, in metri. A terra 0. */
	metres: number;
	/** Quanto è grande: esce crescendo dal numero, e ci rientra. */
	scale: number;
	/** Il muso in su (+) o in giù (−), e l'inclinazione in virata, in gradi. */
	climb: number;
	roll: number;
}

/** Da una tappa alla vicina: ci si inclina, si segue il mezzo, ci si raddrizza un po'. */
export interface Journey extends EyeMove {
	/** Quando il mezzo raggiunge il numero. */
	arrives: number;
	/** `null` prima che esca e dopo che è rientrato. */
	vehicle: (elapsed: number) => Vehicle | null;
}

export type Part = "locomotive" | "carriage" | "plane";

/** Una faccia piana di un mezzo, a schermo. */
export interface Face {
	points: Point[];
	/** Quanta luce prende: 0 in ombra, 1 in piena luce. */
	light: number;
	/** Un finestrino, che è scuro. */
	glass: boolean;
}

/** Dove e come si disegna un pezzo: `x, y` a schermo, il resto come in `Vehicle`. */
export interface Pose extends Point {
	heading: number;
	scale: number;
	climb: number;
	roll: number;
}

const todo = (): never => {
	throw new Error("mappa in 3D: manca ancora");
};

/** La camera piatta, vista da un occhio che guarda il punto che le cade in `at`. */
export function eyeOf(_camera: Camera, _size: Size, _at: Point): Eye {
	return todo();
}

/** La camera piatta che mostra il punto guardato nello stesso posto. */
export function cameraOf(_eye: Eye): Camera {
	return todo();
}

/** Dove cade a schermo un punto alto `metres` sul mare. */
export function see(_p: Point, _metres: number, _eye: Eye, _size: Size): Seen {
	return todo();
}

/** Di quanto si sposta a schermo ciò che sta `metres` sopra `p`, rispetto al suo piede. */
export function lift(_p: Point, _metres: number, _eye: Eye, _size: Size): Point {
	return todo();
}

/** Tutto il viaggio, inclinato. */
export function wholeEye(_route: Route, _size: Size, _inset: Inset): Eye {
	return todo();
}

/** Una tappa da vicino, inclinata. */
export function stopEye(_route: Route, _index: number, _size: Size, _inset: Inset): Eye {
	return todo();
}

/** Di quante volte si alza il rilievo: tre per un paese, meno da vicino, dove i monti si vedono da sé. */
export function reliefOf(_route: Route): number {
	return todo();
}

/** A metà fra due sguardi, girando dalla parte più corta. */
export function blend(_from: Eye, _to: Eye, _t: number): Eye {
	return todo();
}

/** Fra due sguardi lontani: come `flight()`, e intanto si gira e si inclina. */
export function hop(_from: Eye, _to: Eye, _size: Size): EyeMove {
	return todo();
}

/** Dal mondo al viaggio: il globo sta fermo un attimo, gira, si avvicina. */
export function descent(_to: Eye, _size: Size, _inset: Inset): EyeMove {
	return todo();
}

export function journey(_from: Eye, _leg: Leg, _backwards: boolean, _size: Size, _inset: Inset): Journey {
	return todo();
}

/** Le tre carrozze, ognuna sul suo punto della strada, dalla più lontana: escono dal numero e ci rientrano. */
export function carriages(_leg: Leg, _vehicle: Vehicle, _backwards: boolean, _eye: Eye): { part: Part; t: number; heading: number }[] {
	return todo();
}

/** Le facce di un pezzo, dalla più lontana alla più vicina. */
export function facesOf(_part: Part, _pose: Pose, _eye: Pick<Eye, "pitch" | "bearing">): Face[] {
	return todo();
}

/** La sua ombra a terra. */
export function shadowOf(_part: Part, _pose: Pose, _eye: Pick<Eye, "pitch" | "bearing">): Point[] {
	return todo();
}

/** Un numero, o qualunque cosa su cui la strada non passa. */
export interface Hole extends Point {
	radius: number;
}

/** Un punto della strada; `size` è quanto è grande, da 0 a 1. */
export interface Dot extends Point {
	size: number;
}

/**
 * La strada a schermo, a puntini. Stanno fermi sul terreno: girando la mappa non scivolano, e
 * avvicinandosi ne nascono altri in mezzo, crescendo. `place` dice dove cade il punto `t` della tratta, o
 * `null` se non si vede; `drawn` è quanta se n'è già disegnata.
 */
export function roadDots(_place: (t: number) => Point | null, _size: Size, _holes: readonly Hole[], _drawn = 1): Dot[] {
	return todo();
}
