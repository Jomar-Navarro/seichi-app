import { ImageResponse } from "next/og";
import { ensoIconElement } from "@/lib/pwa-icon";

/**
 * Icona per la tab del browser (Fase 25). Convenzione nativa Next
 * (`ImageResponse`/Satori): zero file statici da mantenere, zero dipendenze.
 * Dalla 30g porta l'ensō, il marchio di Seichi (`components/UI/Enso.tsx`,
 * D7): il germoglio è uscito dall'app.
 *
 * Il markup vero e proprio è in `lib/pwa-icon.tsx` (`ensoIconElement`),
 * condiviso con `app/apple-icon.tsx`: le due icone differiscono solo per
 * dimensione, non per disegno.
 */
export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
	return new ImageResponse(ensoIconElement(24), { ...size });
}
