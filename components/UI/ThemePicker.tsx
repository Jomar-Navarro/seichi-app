"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import type { ThemeChoice } from "@/lib/theme";
import { useI18n } from "@/components/features/I18nProvider";
import { useTheme } from "@/components/features/ThemeProvider";
import Chip, { ChipRow, moveInRadioGroup } from "./Chip";

const CHOICES: ThemeChoice[] = ["light", "dark", "system"];
const ICONS = { light: Sun, dark: Moon, system: Monitor } as const;

/**
 * La scelta del tema, tre voci di cui una (#295): la stessa nelle Impostazioni, a parole
 * (`chips`), e a icone (`icons`) dove lo spazio è poco: la barra laterale, e il menu del
 * profilo sul telefono. Un gruppo di radio nei due
 * casi: un solo posto nel Tab, le frecce spostano la scelta.
 *
 * A `setChoice` va l'elemento toccato: è da lì che il tema nuovo si allarga (`movimento.md` 32).
 */
export default function ThemePicker(props: { variant: "chips"; labelledBy: string } | { variant: "icons"; labelledBy?: string }) {
	const { choice, setChoice } = useTheme();
	const { t } = useI18n();

	if (props.variant === "chips") {
		return (
			<ChipRow role="radiogroup" aria-labelledby={props.labelledBy}>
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
		);
	}

	return (
		<div
			role="radiogroup"
			aria-labelledby={props.labelledBy}
			aria-label={props.labelledBy ? undefined : t.theme.label}
			onKeyDown={moveInRadioGroup}
			className="flex p-0.5 rounded-full surface-stone"
		>
			{CHOICES.map((value) => {
				const Icon = ICONS[value];
				const checked = choice === value;
				return (
					<button
						key={value}
						type="button"
						role="radio"
						aria-checked={checked}
						aria-label={t.theme.choices[value]}
						title={t.theme.choices[value]}
						tabIndex={checked ? 0 : -1}
						onClick={(e) => setChoice(value, e.currentTarget)}
						// 40 a vista e 40×44 al tocco: tre da 44 non ci stanno accanto a «Esci»
						// nei 212 della barra. Il margine del tocco sta in alto e in basso, dove
						// non ruba niente al vicino.
						className={`relative w-10 h-10 grid place-items-center rounded-full enabled:cursor-pointer press-small focus-visible:outline-2 focus-visible:outline-foreground after:absolute after:inset-x-0 after:-inset-y-0.5 ${
							checked ? "surface-selected text-foreground" : "text-muted hover:text-foreground"
						}`}
					>
						<Icon size={18} strokeWidth={1.5} aria-hidden />
					</button>
				);
			})}
		</div>
	);
}
