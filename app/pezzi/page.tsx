import { notFound } from "next/navigation";
import Catalogo from "./Catalogo";

/**
 * Il catalogo dei pezzi della v2 (Fase 30, #241): ogni pezzo di
 * `components/UI/` nelle sue forme, nei due temi affiancati.
 *
 * Serve a guardarli prima che una schermata li usi, e agli screenshot della
 * PR. Non è una pagina dell'app: fuori da `next dev` risponde 404, quindi non
 * arriva mai a un utente, e i testi d'esempio non stanno nei dizionari.
 */
export default function Page() {
	if (process.env.NODE_ENV !== "development") notFound();
	return <Catalogo />;
}
