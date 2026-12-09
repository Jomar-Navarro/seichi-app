import type { CSSProperties, ReactElement } from "react";
import { ENSO_PATH } from "@/lib/enso";

/**
 * Il marchio dell'app per manifest e icone PWA: l'ensō (v2, D7, Fase 30g),
 * lo stesso disegno di `components/UI/Enso.tsx`. Il germoglio è uscito.
 *
 * L'icona è **sumi** (D20, #260): l'ensō nell'inchiostro chiaro del tema scuro
 * su un riquadro sumi pieno, gli stessi due colori dello splash scuro.
 *
 * ⚠️ **Un'icona sola, per entrambi i temi**: iOS non lascia a un'app web una
 * variante scura (quelle sono delle app native), e la versione scura che a
 * volte costruisce da sé non è arrivata sull'iPhone né col segno
 * nell'inchiostro né in verde (prova del 2026-12-09, `issue-260`). Sulla carta
 * l'icona restava l'unica chiara in una Home scura; sumi, su una Home chiara è
 * una delle tante icone scure.
 *
 * Colori: `--background-secondary` scuro e `--text-primary` scuro di
 * `app/globals.css`, duplicati come hex perché né `ImageResponse`/Satori né
 * uno script Node fuori dalla build possono leggere una custom property CSS.
 * Lo splash li tiene uguali (`scripts/generate-pwa-splash.mjs`).
 *
 * Usato da `app/icon.tsx` e `app/apple-icon.tsx`; `TSUKI` anche da
 * `app/manifest.ts`, per il colore del tema chiaro. NON da
 * `scripts/generate-pwa-icons.mjs`, che è Node puro e ne tiene una copia.
 */
export const TSUKI = "#f5f1e8";
/** Il riquadro dell'icona: il sumi pieno del tema scuro. */
export const SUMI = "#1b1a18";
/** Il segno: l'inchiostro del tema scuro, la carta con la luce spenta. */
export const INK_ON_SUMI = "#ece6da";

/**
 * L'unico markup che `app/icon.tsx` e `app/apple-icon.tsx` disegnano: sumi
 * pieno, ensō centrato. Cambia solo la dimensione del segno (24 nel favicon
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
		background: SUMI,
	};
	return (
		<div style={wrapper}>
			<svg width={glyphSize} height={glyphSize} viewBox="0 0 100 100" fill={INK_ON_SUMI}>
				<path d={ENSO_PATH} />
			</svg>
		</div>
	);
}
