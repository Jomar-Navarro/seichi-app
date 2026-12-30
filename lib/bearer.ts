import { createHash, timingSafeEqual } from "node:crypto";

/**
 * La richiesta porta `Authorization: Bearer <secret>`? Il confronto è a tempo costante, sugli hash
 * così le lunghezze coincidono sempre.
 *
 * ⚠️ Senza segreto si rifiuta TUTTO: il confronto ingenuo con `Bearer ${process.env.X}` accetterebbe
 * la stringa letterale «Bearer undefined».
 */
export function hasBearer(request: Request, secret: string | undefined): boolean {
	if (!secret) return false;
	const digest = (s: string) => createHash("sha256").update(s).digest();
	return timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`));
}
