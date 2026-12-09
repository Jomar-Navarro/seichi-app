import type { CSSProperties, ReactElement } from "react";
import { ENSO_PATH } from "@/lib/enso";

/**
 * Il marchio dell'app per manifest e icone PWA: l'ensō (v2, D7, Fase 30g),
 * lo stesso disegno di `components/UI/Enso.tsx`. Il germoglio è uscito.
 *
 * Colori: `--color-tsuki` (la carta) e `--color-yoru` (l'inchiostro) di
 * `app/globals.css`, duplicati come hex perché né `ImageResponse`/Satori né
 * uno script Node fuori dalla build possono leggere una custom property CSS.
 *
 * ⚠️ **Si prende deliberatamente il valore CHIARO**: un'icona sulla home
 * screen non «segue» il tema di questa sessione, è un'identità fissata una
 * volta, come il colore di un logo su una confezione. L'icona di un'app è
 * l'unico posto dove il marchio sta in un riquadro (scheda «Dove l'app si
 * presenta», §9): qui il riquadro è la carta, piena.
 *
 * Usato da `app/icon.tsx`, `app/apple-icon.tsx` e `app/manifest.ts`. NON da
 * `scripts/generate-pwa-icons.mjs`, che è Node puro e ne tiene una copia.
 */
export const TSUKI = "#f5f1e8";
export const YORU = "#33373d";
/** ⚠️ PROVA #260, da togliere: l'ensō nel verde del germoglio, per vedere se iOS lo scurisce. */
const SEGNO_PROVA = "#6f8a63";

/**
 * L'unico markup che `app/icon.tsx` e `app/apple-icon.tsx` disegnano: carta
 * piena, ensō centrato. Cambia solo la dimensione del segno (24 nel favicon
 * da 32, 128 nell'apple-touch-icon da 180).
 *
 * Lo sfondo è OPACO: iOS ignora il canale alpha e riempie di nero ciò che è
 * trasparente.
 */
export function ensoIconElement(glyphSize: number): ReactElement {
	const wrapper: CSSProperties = {
		width: "100%",
		height: "100%",
		display: "flex",
		alignItems: "center",
		justifyContent: "center",
		background: TSUKI,
	};
	return (
		<div style={wrapper}>
			<svg width={glyphSize} height={glyphSize} viewBox="0 0 100 100" fill={SEGNO_PROVA}>
				<path d={ENSO_PATH} />
			</svg>
		</div>
	);
}
