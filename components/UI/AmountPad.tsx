"use client";

import { Delete } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, type MouseEvent } from "react";
import { useI18n } from "@/components/features/I18nProvider";
import { decimalSeparator, parseAmountInput } from "@/lib/amount";
import { isDuplicatePress, type LastPress } from "@/lib/duplicate-press";
import { currencyDecimals, splitAmount } from "@/lib/i18n/format";
import { playAmountMotion, type AmountLayout } from "./amount-motion";
import { isTyping } from "./useShortcuts";

/**
 * La cifra e il tastierino della 30d, usati dal movimento e dalla spesa di un viaggio
 * (#305). La valuta è una prop: nel viaggio è quella dello scontrino, non del profilo.
 */

/**
 * Oltre queste cifre intere la cifra del tastierino passa alla misura del
 * riepilogo: con il tetto di `DECIMAL(10,2)` «99999999,99» è un importo valido,
 * e a 76 px uscirebbe dai due bordi di un telefono da 414 (era il difetto del
 * `text-8xl` della #119). Due misure della scala, non una quinta inventata.
 */
const BIG_AMOUNT_MAX_DIGITS = 5;

/*
 * ⚠️ `"sep"` e non `","`: il tasto mostra il separatore decimale della lingua
 * dell'app, la virgola in italiano e il punto in inglese.
 */
const AMOUNT_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "sep", "0", "⌫"];

export function AmountKeypad({
	currency,
	onKey,
	squeeze = false,
}: {
	currency: string;
	/** Un riferimento stabile: lo ascolta anche la tastiera fisica, da un effetto. */
	onKey: (key: string) => void;
	/** Su un telefono basso i tasti cedono da 64 fino a 44: dove sopra c'è un campo in più, lo zero finirebbe sotto il bottone (#309). */
	squeeze?: boolean;
}) {
	const { t, locale } = useI18n();

	/*
	 * La tastiera FISICA scrive l'importo quanto il tastierino (28d), ma solo
	 * mentre il tastierino è montato: nei dettagli ci sono campi di testo veri, e un
	 * ascoltatore sempre acceso ruberebbe le cifre scritte lì. Dove un campo sta accanto al
	 * tastierino, la nota di una spesa senza rete (#309), le cifre scritte lì sono sue. Sotto un
	 * pannello aperto sopra il tastierino è inerte: i tasti sono di chi sta sopra (#344).
	 */
	const padRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		function handlePhysicalKey(e: KeyboardEvent) {
			// Le scorciatoie del browser (Ctrl/Cmd/Alt+cifra) passano.
			if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e)) return;
			if (padRef.current?.closest("[inert]")) return;
			if (e.key >= "0" && e.key <= "9") {
				e.preventDefault();
				onKey(e.key);
			} else if (e.key === "," || e.key === ".") {
				// Entrambi, in entrambe le lingue: il tasto decimale del tastierino
				// numerico scrive l'uno o l'altro secondo il layout. Le migliaia qui
				// non esistono.
				e.preventDefault();
				onKey("sep");
			} else if (e.key === "Backspace") {
				// Senza, Backspace senza un campo a fuoco naviga indietro (Firefox).
				e.preventDefault();
				onKey("⌫");
			}
		}
		window.addEventListener("keydown", handlePhysicalKey);
		return () => window.removeEventListener("keydown", handlePhysicalKey);
	}, [onKey]);

	/*
	 * ⚠️ Su un telefono vero un tocco solo può arrivare come due click, e la cifra si
	 * scriveva doppia: la stessa difesa del PIN. Con l'ora dell'EVENTO e non quella del
	 * gestore, o una pagina occupata accorcerebbe due tocchi veri. `detail` è 0 per Invio e
	 * Spazio: lì non c'è un dito.
	 */
	const lastPress = useRef<LastPress | null>(null);
	function handleClick(e: MouseEvent, key: string) {
		if (e.detail > 0 && isDuplicatePress(lastPress, key, e.timeStamp)) return;
		onKey(key);
	}

	return (
		/*
			Il tastierino: dodici tasti SENZA fondo (scheda §4, [cambia]).
			Prima ogni tasto era una card col suo anello, dodici superfici;
			la griglia si legge da sola, e il tocco lo dice un fondo di
			pietra che compare e sparisce.

			`onClick` e non `onPointerDown`: un tasto funziona anche da
			tastiera (`react.md`), e `touch-manipulation` toglie l'attesa
			del doppio tocco, che era il motivo per scrivere al primo
			contatto.
		*/
		<div ref={padRef} className={`grid grid-cols-3 gap-1 pb-2 ${squeeze ? "grid-rows-4 basis-69 min-h-49 shrink" : "shrink-0"}`}>
			{AMOUNT_KEYS.map((key, i) =>
				// Una valuta senza decimali (lo yen) non ha un separatore
				// (#171): una casella vuota, così lo zero resta sotto l'8.
				key === "sep" && currencyDecimals(currency) === 0 ? (
					<span key={i} aria-hidden="true" />
				) : (
					<button
						key={i}
						type="button"
						onClick={(e) => handleClick(e, key)}
						aria-label={key === "⌫" ? t.transactions.form.deleteDigit : undefined}
						className={`${squeeze ? "" : "h-16"} flex items-center justify-center rounded-inner text-title font-normal text-foreground tabular-nums touch-manipulation cursor-pointer select-none active:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground`}
					>
						{key === "⌫" ? (
							<Delete size={26} strokeWidth={1.5} aria-hidden />
						) : key === "sep" ? (
							decimalSeparator(locale)
						) : (
							key
						)}
					</button>
				),
			)}
		</div>
	);
}

/** Importi rapidi: chip da 36, 44 di bersaglio (v2 §8). Sostituiscono la cifra, non si sommano (#86). */
export function QuickAmounts({
	values,
	label,
	onPick,
}: {
	values: readonly number[];
	label: (value: number) => string;
	onPick: (value: number) => void;
}) {
	return (
		<div className="flex gap-2 pb-2 shrink-0">
			{values.map((v) => (
				<button
					key={v}
					type="button"
					onClick={() => onPick(v)}
					className="flex-1 min-w-0 h-11 flex items-center cursor-pointer group focus-visible:outline-none"
				>
					<span className="w-full h-9 flex items-center justify-center rounded-full surface-stone text-note text-foreground tabular-nums whitespace-nowrap group-active:bg-selected group-focus-visible:outline-2 group-focus-visible:outline-foreground">
						{label(v)}
					</span>
				</button>
			))}
		</div>
	);
}

/**
 * La cifra che si sta scrivendo, così com'è scritta: «42,» resta «42,» finché
 * non arriva il centesimo. Il simbolo e i centesimi più piccoli (scheda §4);
 * oltre `BIG_AMOUNT_MAX_DIGITS` cifre intere, la misura del riepilogo.
 */
export function AmountTyped({ amount, symbol }: { amount: string; symbol: string }) {
	const { locale } = useI18n();
	const sep = decimalSeparator(locale);
	const [integer, decimals] = amount.split(sep);
	const big = (integer ?? "").length <= BIG_AMOUNT_MAX_DIGITS;

	// Ogni carattere ha la sua chiave (29c, #281, scheda §4.5): il simbolo `cu`, lo
	// «0» segnaposto `z`, le cifre intere `i0, i1…` contate da SINISTRA, il
	// separatore `sep`, i decimali `f0, f1…` (la chiave è anche `data-key`, da cui
	// l'effetto li ritrova). Scrivendo «1», «12», «125» la «1»
	// resta la stessa e le altre entrano. Il testo del <p> non cambia.
	const root = useRef<HTMLParagraphElement>(null);
	const layout = useRef<AmountLayout | null>(null);
	const wasBig = useRef(big);

	// Nessuna animazione ritarda lo stato: l'effetto gira dopo il commit, e
	// `playAmountMotion` ne spiega l'interruzione e il movimento ridotto. Al primo
	// render `layout` è null: all'apertura del passo non entra niente.
	useLayoutEffect(() => {
		if (!root.current) return;
		layout.current = playAmountMotion(root.current, layout.current, wasBig.current === big);
		wasBig.current = big;
	}, [amount, big]);

	const char = "inline-block";
	const digits = integer ? Array.from(integer) : [];

	return (
		<p
			ref={root}
			data-amount="typed"
			className={`flex items-baseline whitespace-nowrap tabular-nums text-foreground ${
				big ? "text-amount" : "text-amount-summary"
			}`}
		>
			<span
				key="cu"
				data-key="cu"
				className={`mr-2.5 text-muted ${big ? "text-amount-symbol" : "text-amount-summary-symbol"}`}
			>
				{symbol}
			</span>
			{digits.length === 0 ? (
				<span key="z" data-key="z" className={char}>
					0
				</span>
			) : (
				digits.map((c, i) => (
					<span key={`i${i}`} data-key={`i${i}`} className={char}>
						{c}
					</span>
				))
			)}
			{decimals !== undefined && (
				<span className={big ? "text-amount-cents" : "text-amount-summary-cents"}>
					<span key="sep" data-key="sep" className={char}>
						{sep}
					</span>
					{Array.from(decimals).map((c, i) => (
						<span key={`f${i}`} data-key={`f${i}`} className={char}>
							{c}
						</span>
					))}
				</span>
			)}
		</p>
	);
}

/**
 * La cifra del riepilogo (scheda §5): 56 a 700, il simbolo a 28 in testo
 * secondario, i centesimi a 32. Dal valore letto, non dalla stringa scritta:
 * qui l'importo è finito, e «42,8» si legge «42,80».
 */
export function AmountSummary({ amount, currency, symbol }: { amount: string; currency: string; symbol: string }) {
	const { locale } = useI18n();
	const parsed = parseAmountInput(amount, locale, currency);
	/*
	 * Un importo che non si può salvare (i centesimi di un movimento riaperto
	 * in yen, #171) si mostra com'è scritto, non come zero: lo zero sarebbe un
	 * terzo numero, falso. Il pannello in quel caso si apre sull'importo, che
	 * dice perché; qui ci si arriva solo tornando indietro.
	 */
	const sep = decimalSeparator(locale);
	const { integer, decimal } =
		parsed.status === "ok"
			? splitAmount(parsed.value, { locale, currency })
			: (([i, d]) => ({ integer: i || "0", decimal: d !== undefined ? `${sep}${d}` : "" }))(amount.split(sep));
	return (
		<span
			data-amount="summary"
			className="flex items-baseline whitespace-nowrap tabular-nums text-amount-summary text-foreground"
		>
			<span className="mr-2 text-amount-summary-symbol text-muted">{symbol}</span>
			{integer}
			{decimal && <span className="text-amount-summary-cents">{decimal}</span>}
		</span>
	);
}
