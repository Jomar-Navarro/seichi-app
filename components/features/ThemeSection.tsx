"use client";

import { useId, useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { type ThemeChoice } from "@/lib/theme";
import { fill } from "@/lib/i18n/format";
import Chip, { ChipRow } from "@/components/UI/Chip";
import { useI18n } from "./I18nProvider";
import { useTheme } from "./ThemeProvider";

/* "Siamo già idratati?" — `false` sul server e durante l'idratazione, `true`
   dopo. Non cambia mai, quindi non c'è nulla a cui iscriversi. Un
   useEffect+setState darebbe lo stesso risultato ma è un render a cascata, che
   il lint di React vieta: qui la differenza fra i due render è proprio ciò che
   useSyncExternalStore esiste per esprimere. */
const neverChanges = () => () => {};
const onClient = () => true;
const onServer = () => false;

const CHOICES: ThemeChoice[] = ["light", "dark", "system"];

/**
 * La riga del tema (30f): icona, «Tema» e, con «Sistema» scelto, «ora chiaro»
 * a destra; sotto, tre chip a scelta esclusiva (v2 §8), quello scelto con il
 * fondo di pietra più scuro. Sta dentro uno `StoneGroup`, di cui è una riga.
 */
export default function ThemeSection() {
	const { choice, resolved, setChoice } = useTheme();
	const { t } = useI18n();
	const labelId = useId();

	/*
	 * Con "sistema" `resolved` arriva dal server, che `prefers-color-scheme` non
	 * lo riceve negli header: alla primissima visita è un'ipotesi (scuro), e
	 * solo ThemeProvider la corregge al mount. Per i colori è il lampo già messo
	 * in conto; qui sarebbe una FRASE che dichiara il contrario di ciò che si
	 * vede ("ora scuro" su una pagina chiara). Fino al mount quindi non si dice
	 * niente, e l'icona resta il monitor invece di scegliere fra sole e luna.
	 *
	 * Vale solo per "sistema": con una scelta esplicita il cookie è la fonte, e
	 * il primo render è già quello giusto.
	 */
	const hydrated = useSyncExternalStore(neverChanges, onClient, onServer);
	const knowsResolved = choice !== "system" || hydrated;

	const now = choice === "system" && knowsResolved ? fill(t.theme.now, { theme: t.theme[resolved] }) : null;
	const Icon = !knowsResolved ? Monitor : resolved === "dark" ? Moon : Sun;

	return (
		<div className="px-5 pt-3 pb-2">
			<div className="flex items-center gap-3.5">
				<span aria-hidden className="shrink-0 flex text-muted">
					<Icon size={22} strokeWidth={1.5} />
				</span>
				<span id={labelId} className="flex-1 min-w-0 text-body font-medium">
					{t.theme.label}
				</span>
				{now && <span className="shrink-0 text-note text-muted">{now}</span>}
			</div>
			{/* 36 a sinistra: sotto il titolo, non sotto l'icona (22 + 14). */}
			<div className="mt-1 ml-9">
				{/* Il gruppo di radio è la riga di chip: le frecce spostano la scelta (`ChipRow`). */}
				<ChipRow role="radiogroup" aria-labelledby={labelId}>
					{CHOICES.map((value) => (
						<Chip
							key={value}
							role="radio"
							aria-checked={choice === value}
							selected={choice === value}
							onClick={(e) => setChoice(value, e.currentTarget)}
						>
							{t.theme.choices[value]}
						</Chip>
					))}
				</ChipRow>
			</div>
		</div>
	);
}
