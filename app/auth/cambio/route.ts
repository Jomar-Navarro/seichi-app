import { NextResponse, type NextRequest } from "next/server";
import { addAccount, switchAccount } from "@/lib/cambio-account";

/**
 * Passa a un altro account di questo dispositivo, o ne aggiunge uno (#292). La chiama
 * `useAccountSwitch()`, che poi apre una pagina intera.
 *
 * ⚠️ Una route e non una server action, come l'uscita:
 * - un'action che scrive cookie ridisegna la pagina com'è, e per un istante quella dell'account di
 *   prima si riempirebbe dei dati dell'altro;
 * - senza rete Next la tiene in coda, e si cambierebbe account da soli quando torna.
 */
export async function POST(req: NextRequest) {
	const body: unknown = await req.json().catch(() => null);
	const { userId, email, password } = (body ?? {}) as Record<string, unknown>;
	if (typeof userId === "string") return NextResponse.json(await switchAccount(userId));
	if (typeof email === "string" && typeof password === "string") return NextResponse.json(await addAccount(email, password));
	return NextResponse.json(null, { status: 400 });
}
