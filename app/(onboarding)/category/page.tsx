"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveCategories } from "@/app/(onboarding)/actions";
import {
	Banknote, Briefcase, Award, Gift, ArrowDownLeft,
	ShoppingCart, UtensilsCrossed, Car, HeartPulse, Shirt, Smile, Home,
	Shield, Plane, Building2, Laptop,
	BarChart2, TrendingUp, Bitcoin, PiggyBank,
	Play, Music, Dumbbell, Zap, KeyRound,
} from "lucide-react";
import AuthShell, { AuthHeading } from "@/components/UI/AuthShell";
import Button from "@/components/UI/Button";
import { CheckMark } from "@/components/UI/Checkbox";
import OnboardingProgress from "@/components/UI/OnboardingProgress";
import SectionTitle from "@/components/UI/SectionTitle";
import { useI18n } from "@/components/features/I18nProvider";
import { logClientError } from "@/lib/client-errors";
import { plural } from "@/lib/i18n/format";
import type { Dictionary } from "@/lib/i18n/dictionaries/it";

/** Le chiavi del catalogo dei preset — le stesse di CATEGORY_MAP nella action. */
type PresetKey = keyof Dictionary["presetCategories"];
/** I cinque gruppi del picker. */
type GroupType = keyof Dictionary["onboarding"]["category"]["groups"];

/**
 * L'icona di una riga è nel colore del tipo (D13), al tratto e senza pastiglia.
 * Classi scritte per intero: lo scanner di Tailwind legge il testo.
 */
const ICON_COLOR: Record<GroupType, string> = {
	entrata: "text-midori",
	spesa: "text-aka",
	risparmio: "text-kin",
	investimento: "text-ao",
	abbonamento: "text-murasaki",
};

/**
 * Struttura del picker: gruppo, chiavi e icone.
 *
 * ⚠️ Nessun testo (Fase 19). Titolo e sottotitolo di ogni voce vengono da
 * `t.presetCategories[chiave]`, che è lo STESSO catalogo da cui `saveCategories()`
 * prende il nome da scrivere nel database: se stessero in due posti, la riga
 * potrebbe dire "Groceries" e la categoria creata chiamarsi "Alimentari".
 */
type Group = {
	type: GroupType;
	items: { value: PresetKey; icon: React.ReactNode }[];
};

const ICON_PROPS = { size: 22, strokeWidth: 1.5 } as const;

const TYPE_GROUPS: Group[] = [
	{
		type: "entrata",
		items: [
			{ value: "stipendio", icon: <Banknote {...ICON_PROPS} /> },
			{ value: "freelance", icon: <Briefcase {...ICON_PROPS} /> },
			{ value: "bonus",     icon: <Award {...ICON_PROPS} /> },
			{ value: "regalo",    icon: <Gift {...ICON_PROPS} /> },
			{ value: "rimborso",  icon: <ArrowDownLeft {...ICON_PROPS} /> },
		],
	},
	{
		type: "spesa",
		items: [
			{ value: "alimentari",    icon: <ShoppingCart {...ICON_PROPS} /> },
			{ value: "ristoranti",    icon: <UtensilsCrossed {...ICON_PROPS} /> },
			{ value: "trasporti",     icon: <Car {...ICON_PROPS} /> },
			{ value: "salute",        icon: <HeartPulse {...ICON_PROPS} /> },
			{ value: "abbigliamento", icon: <Shirt {...ICON_PROPS} /> },
			{ value: "svago",         icon: <Smile {...ICON_PROPS} /> },
			{ value: "casa_spesa",    icon: <Home {...ICON_PROPS} /> },
		],
	},
	{
		type: "risparmio",
		items: [
			{ value: "fondo_emergenza", icon: <Shield {...ICON_PROPS} /> },
			{ value: "vacanze",         icon: <Plane {...ICON_PROPS} /> },
			{ value: "obiettivo_casa",  icon: <Building2 {...ICON_PROPS} /> },
			{ value: "elettronica",     icon: <Laptop {...ICON_PROPS} /> },
		],
	},
	{
		type: "investimento",
		items: [
			{ value: "etf",    icon: <BarChart2 {...ICON_PROPS} /> },
			{ value: "azioni", icon: <TrendingUp {...ICON_PROPS} /> },
			{ value: "crypto", icon: <Bitcoin {...ICON_PROPS} /> },
			{ value: "fondi",  icon: <PiggyBank {...ICON_PROPS} /> },
		],
	},
	{
		type: "abbonamento",
		items: [
			{ value: "streaming", icon: <Play {...ICON_PROPS} /> },
			{ value: "musica",    icon: <Music {...ICON_PROPS} /> },
			{ value: "palestra",  icon: <Dumbbell {...ICON_PROPS} /> },
			{ value: "utenze",    icon: <Zap {...ICON_PROPS} /> },
			{ value: "affitto",   icon: <KeyRound {...ICON_PROPS} /> },
		],
	},
];

/**
 * Il divisore di una riga, come nel canvas. Sul telefono una colonna: una linea
 * sopra ogni riga tranne la prima. Dal computer due colonne: una linea sopra le
 * righe dalla terza in poi, e a destra di quelle della colonna sinistra.
 * Le classi sono scritte per intero, una per caso.
 */
function rowDivider(i: number): string {
	if (i === 0) return "lg:shadow-[inset_-1px_0_0_var(--line)]";
	if (i === 1) return "shadow-[inset_0_1px_0_var(--line)] lg:shadow-none";
	return i % 2 === 0
		? "shadow-[inset_0_1px_0_var(--line)] lg:shadow-[inset_0_1px_0_var(--line),inset_-1px_0_0_var(--line)]"
		: "shadow-[inset_0_1px_0_var(--line)]";
}

export default function CategoryPage() {
	const { t, locale } = useI18n();
	const [selected, setSelected] = useState<string[]>([]);
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const router = useRouter();
	const c = t.onboarding.category;

	const toggle = (value: string) =>
		setSelected((prev) =>
			prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value],
		);

	const handleComplete = async () => {
		setIsLoading(true);
		setError(null);
		// `catch` e non `finally`: su un salvataggio riuscito il bottone deve
		// restare spento fino alla navigazione. Una promise rifiutata (rete,
		// sessione) invece lo lasciava spento per sempre, senza un messaggio.
		try {
			const result = await saveCategories(selected);
			if ("error" in result) {
				setError(result.error ?? t.common.unknownError);
				setIsLoading(false);
				return;
			}
			router.push("/");
		} catch (e) {
			logClientError("[onboarding] categorie:", e);
			setError(t.common.genericError);
			setIsLoading(false);
		}
	};

	const none = selected.length === 0;
	const label = isLoading
		? t.common.saving
		: none
			? c.ctaNone
			: `${c.cta} · ${plural(c.count, selected.length, locale)}`;

	return (
		<AuthShell wide>
			{/* Spazio per la barra fissa in fondo: la lista scorre sotto, e l'ultima
			    riga deve poter salire sopra il bottone. */}
			<div className={error ? "pb-44" : "pb-32"}>
				<OnboardingProgress step={3} t={t.onboarding} />
				<div className="mt-8">
					<AuthHeading title={c.heading} description={c.description} mark={false} />
				</div>

				<div className="mt-8 flex flex-col gap-8">
					{TYPE_GROUPS.map((group) => (
						<section key={group.type} aria-labelledby={`cat-${group.type}`}>
							<SectionTitle id={`cat-${group.type}`}>{c.groups[group.type]}</SectionTitle>
							<div className="surface-stone rounded-card overflow-hidden grid grid-cols-1 lg:grid-cols-2">
								{group.items.map((item, i) => {
									const on = selected.includes(item.value);
									return (
										<button
											key={item.value}
											type="button"
											role="checkbox"
											aria-checked={on}
											onClick={() => toggle(item.value)}
											className={`flex items-center gap-3.5 min-h-16 px-5 py-2.5 text-left text-foreground cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground ${rowDivider(i)}`}
										>
											<span aria-hidden className={`shrink-0 flex ${ICON_COLOR[group.type]}`}>
												{item.icon}
											</span>
											<span className="flex-1 min-w-0 flex flex-col">
												<span className="text-body font-medium">{t.presetCategories[item.value].title}</span>
												<span className="text-note text-muted">{t.presetCategories[item.value].subtitle}</span>
											</span>
											<CheckMark checked={on} />
										</button>
									);
								})}
							</div>
						</section>
					))}
				</div>
			</div>

			{/* Il bottone resta in fondo mentre la lista scorre (D18: è l'unico
			    comando della pagina). Chi ne ha scelte tre in cima non deve
			    scorrere 25 righe per trovarlo. La sfumatura in cima alla barra
			    lascia passare il tocco alle righe sotto: lo prendono solo il
			    bottone e l'errore. */}
			<div className="fixed inset-x-0 bottom-0 z-30 pointer-events-none flex flex-col items-stretch lg:items-center px-5 pt-12 pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:pb-10 bottom-fade">
				{error && (
					<p role="alert" className="mb-3 text-note text-aka-ink text-center pointer-events-auto">
						{error}
					</p>
				)}
				<Button onClick={handleComplete} disabled={none || isLoading} className="w-full lg:w-100 pointer-events-auto">
					{label}
				</Button>
			</div>
		</AuthShell>
	);
}
