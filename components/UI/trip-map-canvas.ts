import type { Point } from "@/lib/stops-motion";
import { curveAt, type Leg, type Route, type Size } from "@/lib/trip-map";
import { altitudeAt, convoy, facesOf, roadDots, see, shadowOf, type Dot, type Eye, type Hole, type Part, type Pose, type Vehicle } from "@/lib/trip-map-depth";

/**
 * La strada e i mezzi di carta della mappa inclinata (#320; scheda
 * `docs/design/schede/viaggi-movimento.md` § 5): una tela fra il mondo e i numeri. Le forme e i conti
 * stanno in `lib/trip-map-depth.ts`; qui si dipinge, quando lo dice la scena.
 *
 * Movimento ridotto: la tela disegna solo la strada, perché nessun mezzo parte.
 */

/** Un mezzo per strada: solo quelli di carta. Gli altri li porta la scena, col loro disco. */
export interface Riding {
	leg: Leg;
	vehicle: Vehicle;
	backwards: boolean;
}

export interface Painting {
	eye: Eye;
	size: Size;
	route: Route;
	/** Quanta strada di ogni tratta è già disegnata. */
	drawn: readonly number[];
	/** Quanto si vede la strada del viaggio, da 0 a 1: da vicino a una città lascia il posto ai posti da vedere (#378). */
	shown: number;
	/** La strada di un giorno, da un posto al prossimo, e quanto si vede. */
	day: readonly Leg[];
	dayShown: number;
	/** I numeri e i cerchietti, che la strada non attraversa. */
	holes: readonly Hole[];
	riding: Riding | null;
}

const DOT_RADIUS = 1.6;
/** La traccia a terra di chi vola: più fine, è solo la sua ombra. */
const TRACE_RADIUS = 1.1;
const MODEL_SCALE = 1.15;
/** Da quasi dritta la traccia starebbe sotto l'arco: si vede da qui in su. */
const TRACE_FROM_PITCH = 7;
/** L'aereo sta un po' sopra il suo filo. */
const PLANE_RISE = 6;
/** Fuori dalla tela: lì si disegna la forma di cui si vuole solo l'ombra. */
const AWAY = 10_000;

type Ink = "road" | "edge" | "trace" | "paper" | "paper-shade" | "paper-line" | "glass";
const channels = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

export class TripMapCanvas {
	readonly el = document.createElement("canvas");
	private readonly pen = this.el.getContext("2d");
	private ratio = 1;

	/** `ground` dice dove cade a schermo un punto a terra, sul rilievo. */
	constructor(private readonly ground: (p: Point) => Point) {
		Object.assign(this.el.style, { position: "absolute", left: "0", top: "0", width: "100%", height: "100%" });
		this.el.setAttribute("aria-hidden", "true");
	}

	resize({ width, height }: Size, ratio: number) {
		this.ratio = Math.min(3, ratio);
		this.el.width = Math.round(width * this.ratio);
		this.el.height = Math.round(height * this.ratio);
	}

	paint({ eye, size, route, drawn, shown, day, dayShown, holes, riding }: Painting) {
		const { pen, el } = this;
		if (!pen) return;
		// I colori sono del tema e del tipo di mappa: li sa il CSS, e una tela non legge `var()`.
		const style = getComputedStyle(el);
		const ink = (name: Ink) => style.getPropertyValue(`--map-${name}`).trim();
		pen.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
		pen.clearRect(0, 0, size.width, size.height);

		const legs = [...route.legs.map((leg, i) => ({ leg, until: drawn[i] ?? 1, alpha: shown })), ...day.map((leg) => ({ leg, until: 1, alpha: dayShown }))];
		for (const { leg, until, alpha } of legs) {
			if (until <= 0 || alpha <= 0) continue;
			pen.globalAlpha = alpha;
			// ⚡ L'arco e la sua traccia passano dagli stessi punti: dove stanno a terra si chiede una volta sola.
			const feet = new Map<number, Point>();
			const foot = (t: number) => {
				const at = feet.get(t) ?? this.ground(curveAt(leg, t));
				feet.set(t, at);
				return at;
			};
			const trace = (t: number) => (see(curveAt(leg, t), 0, eye, size).visible ? foot(t) : null);
			if (leg.mode !== "aereo") {
				this.dots(roadDots(trace, size, holes, until), DOT_RADIUS, ink("road"), ink("edge"));
				continue;
			}
			if (eye.pitch > TRACE_FROM_PITCH) this.dots(roadDots(trace, size, holes, until), TRACE_RADIUS, ink("trace"));
			const arc = (t: number) => this.above(curveAt(leg, t), altitudeAt(leg, t), eye, size, () => foot(t));
			this.dots(roadDots(arc, size, holes, until), DOT_RADIUS, ink("road"), ink("edge"));
		}
		pen.globalAlpha = 1;
		if (riding) this.ride(riding, eye, size, ink);
	}

	/** Un punto in aria: il suo piede lo dà la libreria, quanto sale il conto; `null` dietro il globo. */
	private above(p: Point, metres: number, eye: Eye, size: Size, ground = () => this.ground(p)): Point | null {
		const top = see(p, metres, eye, size);
		if (!top.visible) return null;
		const [foot, at] = [see(p, 0, eye, size), ground()];
		return { x: at.x + top.x - foot.x, y: at.y + top.y - foot.y };
	}

	private dots(dots: readonly Dot[], radius: number, color: string, halo?: string) {
		const pen = this.pen!;
		for (const [fill, extra] of [[halo, 1], [color, 0]] as const) {
			if (!fill) continue;
			pen.fillStyle = fill;
			pen.beginPath();
			for (const { x, y, size } of dots) {
				const r = (radius + extra) * size;
				pen.moveTo(x + r, y);
				pen.arc(x, y, r, 0, 2 * Math.PI);
			}
			pen.fill();
		}
	}

	private ride({ leg, vehicle, backwards }: Riding, eye: Eye, size: Size, ink: (name: Ink) => string) {
		const scale = MODEL_SCALE * vehicle.scale;
		if (scale <= 0) return;
		if (leg.mode === "aereo") {
			const p = curveAt(leg, vehicle.t);
			const foot = this.ground(p);
			const top = this.above(p, vehicle.metres, eye, size);
			if (!top) return;
			const pose: Pose = { ...top, y: top.y - PLANE_RISE * vehicle.scale, heading: vehicle.heading, scale, climb: vehicle.climb, roll: vehicle.roll };
			this.shadow("plane", { ...pose, ...foot, scale: scale * 0.8 }, eye, 0.34);
			this.thread(foot, { x: top.x, y: top.y + 8 }, ink("trace"));
			this.model("plane", pose, eye, ink);
			return;
		}
		// Prima tutte le ombre: quella di una carrozza non deve cadere sopra la carrozza accanto.
		const pieces = convoy(leg, vehicle, backwards, eye).map(({ part, t, heading }) => ({ part, pose: { ...this.ground(curveAt(leg, t)), heading, scale, climb: 0, roll: 0 } }));
		for (const { part, pose } of pieces) this.shadow(part, { ...pose, x: pose.x + 2, y: pose.y + 2 }, eye, 0.4);
		for (const { part, pose } of pieces) this.model(part, pose, eye, ink);
	}

	/** Il filo di punti che lega l'aereo alla sua ombra. */
	private thread(from: Point, to: Point, color: string) {
		const pen = this.pen!;
		pen.strokeStyle = color;
		pen.lineWidth = 1;
		pen.setLineDash([2, 4]);
		pen.beginPath();
		pen.moveTo(from.x, from.y);
		pen.lineTo(to.x, to.y);
		pen.stroke();
		pen.setLineDash([]);
	}

	private outline(points: readonly Point[], dx = 0) {
		const pen = this.pen!;
		pen.beginPath();
		for (const [i, { x, y }] of points.entries()) pen[i === 0 ? "moveTo" : "lineTo"](x + dx, y);
		pen.closePath();
	}

	private model(part: Part, pose: Pose, eye: Eye, ink: (name: Ink) => string) {
		const pen = this.pen!;
		const [lit, shade] = [channels(ink("paper")), channels(ink("paper-shade"))];
		const line = ink("paper-line");
		pen.lineJoin = "round";
		for (const { points, light, glass } of facesOf(part, pose, eye)) {
			const color = glass ? ink("glass") : `rgb(${lit.map((value, i) => Math.round(shade[i] + (value - shade[i]) * light)).join()})`;
			pen.fillStyle = color;
			// Carta chiara su terra chiara si perde: lì ha un contorno. Altrove il bordo chiude le fessure fra le facce.
			pen.strokeStyle = line === "transparent" ? color : line;
			pen.lineWidth = line === "transparent" ? 0.6 : 0.9;
			this.outline(points);
			pen.fill();
			pen.stroke();
		}
	}

	/**
	 * L'ombra morbida di una forma disegnata fuori dalla tela. ⚠️ Non con `filter`, che Safari su una tela
	 * non conosce: l'ombra resterebbe netta.
	 */
	private shadow(part: Part, pose: Pose, eye: Eye, alpha: number) {
		const pen = this.pen!;
		pen.save();
		pen.shadowColor = `rgb(0 0 0 / ${alpha})`;
		pen.shadowBlur = 5 * this.ratio;
		// Lo spostamento dell'ombra è in pixel della tela: la scala del disegno non lo tocca.
		pen.shadowOffsetX = AWAY * this.ratio;
		pen.fillStyle = "#000";
		this.outline(shadowOf(part, pose, eye), -AWAY);
		pen.fill();
		pen.restore();
	}
}
