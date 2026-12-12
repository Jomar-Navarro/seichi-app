/**
 * La molla del movimento (#279, v2 D28): senza rimbalzo, cioè smorzata al punto
 * giusto, con la sua soluzione esatta.
 *
 * Serve dove un gesto può arrivare mentre il precedente si sta ancora muovendo:
 * una curva con una durata riparte da ferma, una molla riparte dalla posizione E
 * dalla velocità di adesso. Altrove basta una curva CSS.
 *
 * Qui c'è solo la matematica. Chi anima chiede i fotogrammi tutti insieme e li
 * dà a `element.animate()`, che dove può li esegue fuori dal filo principale:
 * un ciclo in JavaScript perderebbe colpi proprio mentre React monta la pagina
 * nuova. Interrotta, la molla si interroga con `springAt()` al tempo trascorso.
 */
export interface Spring {
	from: number;
	to: number;
	/** La velocità alla partenza, in unità al secondo. */
	velocity: number;
	/** Quanto ci mette, a occhio, in secondi: più è piccola, più è pronta. */
	response: number;
}

/** Posizione e velocità dopo `seconds` dalla partenza. */
export function springAt({ from, to, velocity, response }: Spring, seconds: number) {
	const w = (2 * Math.PI) / response;
	const a = from - to;
	const b = velocity + w * a;
	const decay = Math.exp(-w * seconds);
	return {
		value: to + (a + b * seconds) * decay,
		velocity: (b - w * (a + b * seconds)) * decay,
	};
}

/** Oltre questo tempo una molla è ferma comunque: un tetto, non una durata. */
const MAX_SECONDS = 3;

/** Un fotogramma a 60 al secondo; fra l'uno e l'altro interpola il browser. */
export const FRAME_SECONDS = 1 / 60;

/**
 * Dopo quanti fotogrammi la molla è arrivata: più vicina di `precision` alla
 * meta, e troppo lenta per riallontanarsene.
 */
export function springFrameCount(spring: Spring, precision: number): number {
	const limit = Math.ceil(MAX_SECONDS / FRAME_SECONDS);
	for (let frame = 0; frame < limit; frame++) {
		const { value, velocity } = springAt(spring, frame * FRAME_SECONDS);
		const left = Math.abs(value - spring.to);
		if (left < precision && Math.abs(velocity) * spring.response < precision * 2 * Math.PI) return frame;
	}
	return limit;
}

/**
 * Le posizioni della molla fotogramma per fotogramma, l'ultima sulla meta: da
 * dare a `element.animate()`, che interpola fra l'una e l'altra. La durata è
 * `(frames.length - 1) * FRAME_SECONDS`. Già ferma sulla meta, due fotogrammi.
 */
export function springFrames(spring: Spring, precision: number): number[] {
	const count = Math.max(springFrameCount(spring, precision), 1);
	return Array.from({ length: count + 1 }, (_, i) =>
		i === count ? spring.to : springAt(spring, i * FRAME_SECONDS).value,
	);
}
