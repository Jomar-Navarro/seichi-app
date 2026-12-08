import Enso from "@/components/UI/Enso";

/**
 * Velo di apertura — resta fermo un istante, poi si dissolve da sé
 * (`zg-boot-out`, globals.css). Copre {children} nel root layout finché non
 * si toglie: continua visivamente lo splash che l'OS mostra per la PWA
 * installata (stesso `--background`, letto dal manifest — vedi
 * `app/manifest.ts`), invece di lasciare che il primo contenuto vero appaia
 * grezzo nell'istante subito dopo.
 *
 * ⚠️ Nessun JavaScript, di proposito. Questa app non ha uno stato "sto
 * ancora caricando" lato client per il boot: le pagine sono Server
 * Component, quindi il contenuto reale è GIÀ nell'HTML arrivato dal server
 * nello stesso payload — non c'è nulla da aspettare, solo un istante da
 * coprire perché l'assestamento visivo (font, immagini, il resto del
 * layout) non si veda grezzo. Un'animazione CSS pura non può quindi
 * "sbagliare" aspettando un evento che non arriverebbe mai.
 *
 * ⚠️ `aria-hidden`: è un velo decorativo che sparisce da solo in meno di un
 * secondo, non un contenuto che uno screen reader deve annunciare — e senza
 * questo verrebbe letto PRIMA della pagina vera a ogni apertura.
 *
 * ⚠️ `pointer-events: none` STATICO, non animato: la prima versione lo
 * otteneva animando `visibility` nel keyframe, mai collaudato su WebKit
 * vero. Qui il velo semplicemente non intercetta mai i tocchi — a opacità
 * piena non c'è comunque nulla sotto da vedere per poterlo toccare
 * consapevolmente, e la finestra di sovrapposizione è sotto il secondo.
 *
 * ⚠️ `z-70`, sopra il velo di blocco PIN (`AppLockScreen`, z-65): su un
 * dispositivo con blocco attivo la sequenza è splash → (una volta svanito)
 * schermata di sblocco, mai il contrario.
 *
 * Dalla 30g il marchio è l'ensō da 72, da solo, senza riquadro: lo stesso del
 * benvenuto e dello sblocco, e delle `apple-touch-startup-image`
 * (`scripts/generate-pwa-splash.mjs`), che lo mettono nello stesso punto, così
 * il passaggio dallo splash nativo a questo velo non fa saltare il segno.
 * Gli aloni sono quelli di tutte le pagine dove l'app si presenta.
 *
 * Movimento ridotto: nessuna animazione propria oltre `zg-boot-out`, che resta
 * (è una dissolvenza; vedi `stili.md`).
 */
export default function BootSplash() {
	return (
		<div
			aria-hidden="true"
			className="fixed inset-0 z-70 flex flex-col items-center justify-center overflow-hidden pointer-events-none zg-boot-out"
			style={{ background: "var(--background)" }}
		>
			<div className="circle-1" />
			<div className="circle-3" />

			<div className="relative flex flex-col items-center gap-5.5">
				<Enso size={72} decorative />

				<div className="flex flex-col items-center gap-2">
					<span className="text-title text-foreground">Seichi</span>
					<span className="text-note text-muted">整地</span>
				</div>
			</div>
		</div>
	);
}
