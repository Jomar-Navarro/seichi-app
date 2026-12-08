"use client";

import { CheckMark } from "@/components/UI/Checkbox";
import { useI18n } from "@/components/features/I18nProvider";
import { fill } from "@/lib/i18n/format";
import { PASSWORD_MIN_LENGTH } from "@/lib/password";

/**
 * I cinque requisiti della password, come elenco di testo secondario da 14: un
 * cerchio vuoto davanti a ciascuno, che diventa una spunta nell'inchiostro
 * principale quando il requisito è soddisfatto (scheda 30g, §3).
 *
 * Niente verde: «soddisfatto» non è un'entrata, e il colore dei tipi non si
 * presta a uno stato (v2 §6). La spunta c'è anche per chi non vede il colore.
 *
 * ⚠️ Le regole stanno QUI, accanto alle frasi: la soglia di lunghezza viene da
 * `PASSWORD_MIN_LENGTH`, non da un «8» scritto due volte (la regex e la frase
 * potevano divergere in silenzio).
 */
const REQUIREMENTS = [
	{ key: "length", regex: new RegExp(`.{${PASSWORD_MIN_LENGTH},}`) },
	{ key: "number", regex: /[0-9]/ },
	{ key: "lowercase", regex: /[a-z]/ },
	{ key: "uppercase", regex: /[A-Z]/ },
	{ key: "special", regex: /[^A-Za-z0-9]/ },
] as const;

export default function PasswordRequirements({ password, id }: { password: string; id: string }) {
	const { t } = useI18n();

	return (
		<ul id={id} aria-label={t.auth.signUp.requirementsLabel} className="flex flex-col gap-1">
			{REQUIREMENTS.map((req) => {
				const met = req.regex.test(password);
				const label =
					req.key === "length"
						? fill(t.auth.signUp.requirements.length, { n: PASSWORD_MIN_LENGTH })
						: t.auth.signUp.requirements[req.key];
				return (
					<li
						key={req.key}
						className={`min-h-5 flex items-center gap-2.5 text-note ${met ? "text-foreground" : "text-muted"}`}
					>
						<CheckMark checked={met} size="sm" />
						<span>{label}</span>
					</li>
				);
			})}
		</ul>
	);
}
