"use client";

import { useId, useState } from "react";
import {
	ArrowLeftRight,
	Bus,
	Download,
	Globe,
	Landmark,
	LogOut,
	Paperclip,
	PiggyBank,
	Plane,
	Plus,
	Repeat,
	ShoppingCart,
	Tags,
	Trash2,
	TrendingUp,
	Utensils,
} from "lucide-react";
import Button from "@/components/UI/Button";
import Checkbox, { CheckMark } from "@/components/UI/Checkbox";
import Chip, { ChipRow } from "@/components/UI/Chip";
import CommandRow from "@/components/UI/CommandRow";
import EmptyGroup from "@/components/UI/EmptyGroup";
import Field from "@/components/UI/Field";
import { ListDay, ListRow, ListSheet } from "@/components/UI/List";
import PageHeader from "@/components/UI/PageHeader";
import ProgressBar from "@/components/UI/ProgressBar";
import SectionTitle from "@/components/UI/SectionTitle";
import ShareRow from "@/components/UI/ShareRow";
import { GlassCard, StoneGroup } from "@/components/UI/Surface";
import TextArea from "@/components/UI/TextArea";
import TextAction from "@/components/UI/TextAction";
import ThemePicker from "@/components/UI/ThemePicker";

/*
 * Il catalogo è fuori dall'app (404 fuori da `next dev`, vedi `page.tsx`):
 * i testi sono i dati del mockup della home, scritti qui e non nei dizionari.
 *
 * I due temi stanno affiancati: `.dark` su un contenitore ridefinisce i token
 * per il suo sottoalbero, lo stesso meccanismo di `.paper` (globals.css). Vale
 * perché nessun pezzo usa la variante `dark:` di Tailwind, che guarderebbe
 * `<html>`.
 */

const ICON = { size: 22, strokeWidth: 1.5 } as const;

export default function Catalogo() {
	return (
		<div className="min-h-dvh grid grid-cols-1 xl:grid-cols-2">
			<Tema />
			<Tema dark />
		</div>
	);
}

function Tema({ dark = false }: { dark?: boolean }) {
	const [conto, setConto] = useState("tutti");
	const [consenso, setConsenso] = useState(false);
	const [importo, setImporto] = useState("12,345");
	const [note, setNote] = useState("");
	const temaId = useId();

	return (
		<div
			className={`${dark ? "dark" : ""} text-foreground [background:var(--background)] px-5 pt-8 pb-12 lg:px-10`}
		>
			<div className="max-w-[414px] mx-auto flex flex-col gap-8">
				<PageHeader title={dark ? "Pezzi · sumi" : "Pezzi · chiaro"} backHref="/" action={<TextAction href="/">Home →</TextAction>} />

				<section>
					<SectionTitle>Testo</SectionTitle>
					<div className="flex flex-col gap-1">
						<p className="text-hero tabular-nums">€ 9.699<span className="text-[24px] tracking-normal text-muted">,60</span></p>
						<p className="text-title">Titolo di pagina</p>
						<p className="text-section">Titolo di sezione</p>
						<p className="text-body">Testo e righe di lista, 16</p>
						<p className="text-note text-muted">Testo secondario, 14</p>
						<p className="text-caption text-muted">Didascalia, 12</p>
						<p className="text-body font-medium text-aka-ink">Testo nell&apos;inchiostro aka</p>
					</div>
				</section>

				<GlassCard aria-label="Saldo e flusso">
					<p className="text-note text-muted underline decoration-dotted underline-offset-4 decoration-line-strong">Saldo · 3 conti attivi</p>
					<p className="mt-1.5 text-hero tabular-nums">€ 9.699<span className="text-[24px] tracking-normal text-muted">,60</span></p>
					<div className="h-px my-5 bg-line" />
					<p className="text-note text-muted">Flusso · novembre</p>
					<p className="mt-1 text-title tracking-[-0.4px] tabular-nums text-midori-ink">+ € 1.343,68</p>
				</GlassCard>

				<section>
					<SectionTitle>Messi da parte</SectionTitle>
					<StoneGroup>
						<div className="flex items-center gap-3.5 px-5 py-4">
							<PiggyBank {...ICON} className="shrink-0 text-kin" aria-hidden />
							<div className="flex-1 min-w-0 flex flex-col gap-1.5">
								<div className="flex items-baseline justify-between text-body font-medium">
									<span>Risparmi</span>
									<span className="tabular-nums">€ 150,00</span>
								</div>
								<ProgressBar value={0.46} tone="kin" />
								<span className="text-caption font-normal text-muted">46% dei traguardi</span>
							</div>
						</div>
						<div className="flex items-center gap-3.5 px-5 py-4">
							<TrendingUp {...ICON} className="shrink-0 text-ao" aria-hidden />
							<div className="flex-1 flex items-baseline justify-between text-body font-medium">
								<span>Investimenti</span>
								<span className="tabular-nums">€ 300,00</span>
							</div>
						</div>
					</StoneGroup>
				</section>

				<section>
					<SectionTitle action={<TextAction href="/">Vedi tutti →</TextAction>}>Movimenti recenti</SectionTitle>
					<ListSheet>
						<ListDay label="Oggi">
							<ListRow
								icon={<ShoppingCart {...ICON} />}
								tone="aka"
								title="Alimentari"
								titleMark={<Paperclip size={13} strokeWidth={1.75} className="shrink-0 text-muted" aria-label="Con ricevuta" />}
								subtitle="Spesa della settimana"
								amount="− € 42,80"
								onClick={() => {}}
							/>
							<ListRow icon={<Utensils {...ICON} />} tone="aka" title="Ristoranti" subtitle="Pranzo con Marta" amount="− € 18,50" onClick={() => {}} />
						</ListDay>
						<ListDay label="Ieri">
							<ListRow icon={<ArrowLeftRight {...ICON} />} tone="neutral" title="Conto corrente → Conto risparmio" amount="€ 200,00" onClick={() => {}} />
							<ListRow icon={<Bus {...ICON} />} tone="aka" title="Trasporti" subtitle="Contanti" amount="− € 2,20" onClick={() => {}} />
						</ListDay>
						<ListDay label="22 novembre">
							<ListRow icon={<Repeat {...ICON} />} tone="murasaki" title="Abbonamenti" subtitle="Spotify" amount="− € 11,99" onClick={() => {}} />
						</ListDay>
					</ListSheet>
				</section>

				<section>
					<SectionTitle>Riga con la sua parte</SectionTitle>
					<StoneGroup>
						<ShareRow icon={<PiggyBank {...ICON} />} tone="kin" title="Risparmi" amount="€ 2.140,00" share={0.43} caption="43% dei traguardi" href="/pezzi" />
						<ShareRow icon={<Plane {...ICON} />} tone="kin" title="Vacanza in Giappone" amount="€ 1.200,00" share={0.4} caption="40% di € 3.000" captionEnd="agosto 2027" href="/pezzi" current />
						<ShareRow icon={<TrendingUp {...ICON} />} tone="ao" title="Investimenti" amount="€ 3.500,00" />
					</StoneGroup>
					{/* Senza icona la linea parte dal margine, sotto il testo (30i). */}
					<StoneGroup divider="text" className="mt-3">
						<ShareRow tone="ao" title="Obbligazioni" amount="€ 900,00" share={0.75} caption="75%" />
						<ShareRow tone="ao" title="Crypto" amount="€ 300,00" share={0.25} caption="25%" />
					</StoneGroup>
				</section>

				<section>
					<SectionTitle>Gruppo vuoto</SectionTitle>
					<EmptyGroup
						title="Nessun obiettivo ancora"
						description="Dai un nome e un traguardo a ciò per cui metti via dei soldi."
						actionLabel="Crea obiettivo"
						onAction={() => {}}
					/>
				</section>

				<section>
					<SectionTitle>Preferenze</SectionTitle>
					<StoneGroup>
						<CommandRow icon={<Tags {...ICON} />} label="Categorie" value="24" trailing="page" href="/pezzi" />
						<CommandRow icon={<Globe {...ICON} />} label="Lingua" value="Italiano" trailing="menu" onClick={() => {}} expanded={false} />
						<CommandRow icon={<Download {...ICON} />} label="Esporta dati" subtitle="CSV di tutti i movimenti" trailing="page" href="/pezzi" />
						<CommandRow icon={<LogOut {...ICON} />} label="Esci" trailing="none" onClick={() => {}} />
						<CommandRow icon={<Trash2 {...ICON} />} label="Elimina l'account" tone="danger" trailing="page" href="/pezzi" />
					</StoneGroup>
				</section>

				<section>
					<SectionTitle>Chip</SectionTitle>
					<ChipRow role="radiogroup" aria-label="Conto">
						{[
							["tutti", "Tutti i conti", undefined],
							["corrente", "Conto corrente", "var(--color-ao)"],
							["contanti", "Contanti", "var(--color-kin)"],
							["risparmio", "Conto risparmio", "var(--color-midori)"],
						].map(([id, label, dot]) => (
							<Chip key={id} role="radio" aria-checked={conto === id} selected={conto === id} dot={dot} onClick={() => setConto(id!)}>
								{label}
							</Chip>
						))}
					</ChipRow>
				</section>

				{/* La scelta vera, del browser: le due colonne mostrano la stessa. */}
				<section className="flex flex-col gap-3">
					<SectionTitle className="mb-0">Tema</SectionTitle>
					<ThemePicker variant="chips" labelledBy={temaId} />
					<div className="flex">
						<ThemePicker variant="icons" />
					</div>
				</section>

				<section className="flex flex-col gap-4">
					<SectionTitle className="mb-0">Campi e caselle</SectionTitle>
					<Field label="Email" type="email" defaultValue="luca.bianchi@esempio.it" />
					<Field
						label="Limite al mese"
						inputMode="decimal"
						leading="€"
						value={importo}
						onChange={(e) => setImporto(e.target.value)}
						error={importo.includes(",") && importo.split(",")[1].length > 2 ? "Al massimo due decimali." : undefined}
						hint="Un tetto, non un consiglio."
					/>
					<TextArea label="Note" max={1000} value={note} onChange={setNote} placeholder="Facoltativo" />
					<Checkbox checked={consenso} onChange={setConsenso}>
						Ho letto e accetto l&apos;informativa sulla privacy
					</Checkbox>
					<ul className="flex flex-col gap-1">
						<li className="flex items-center gap-2.5 text-note"><CheckMark checked size="sm" />Almeno 8 caratteri</li>
						<li className="flex items-center gap-2.5 text-note text-muted"><CheckMark checked={false} size="sm" />Un simbolo</li>
					</ul>
				</section>

				<section className="flex flex-col gap-3">
					<SectionTitle className="mb-0">Bottoni</SectionTitle>
					<Button icon={<Plus size={20} strokeWidth={1.75} aria-hidden />}>Nuovo movimento</Button>
					<Button variant="secondary">Continua con Google</Button>
					<Button variant="secondary" disabled>Disattivato</Button>
					<div className="flex items-center gap-4">
						<Button variant="secondary" href="/pezzi">Nuovo conto</Button>
						<TextAction onClick={() => {}}>Ho capito</TextAction>
					</div>
				</section>

				<section>
					<SectionTitle>Progresso</SectionTitle>
					<StoneGroup divider="full">
						{(["midori", "aka", "ao", "kin", "murasaki"] as const).map((tone, i) => (
							<div key={tone} className="px-5 py-4 flex flex-col gap-2">
								<div className="flex items-center gap-3.5 text-body font-medium">
									<Landmark {...ICON} className="shrink-0 text-muted" aria-hidden />
									{tone}
								</div>
								<ProgressBar value={[0.2, 1.3, 0.55, 0.46, 0.8][i]} tone={tone} label={`${tone}`} />
							</div>
						))}
					</StoneGroup>
				</section>
			</div>
		</div>
	);
}
