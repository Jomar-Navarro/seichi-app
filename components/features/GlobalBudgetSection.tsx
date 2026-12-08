"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Gauge, Repeat, Wallet } from "lucide-react";
import { getAvailableThisMonth, getGlobalBudget, setBudget } from "@/app/(main)/budget-actions";
import { useI18n } from "@/components/features/I18nProvider";
import ExplainTerm from "@/components/UI/ExplainTerm";
import { StoneGroup } from "@/components/UI/Surface";
import TextAction from "@/components/UI/TextAction";
import { currencyDecimals, currencySymbol, fill } from "@/lib/i18n/format";
import { clientClock } from "@/lib/dates";
import { amountErrorMessage, formatAmountInput, parseAmountInput, amountInputMode } from "@/lib/amount";
import { formatBalance } from "@/lib/transaction-utils";
import { logClientError } from "@/lib/client-errors";

/**
 * Il gruppo «Budget» di Impostazioni (30f): tre righe in uno `StoneGroup`,
 * come quelle delle `CommandRow` (icona a 22 al tratto, titolo da 16 a 500,
 * valore a destra), ma senza «›» né «⌄»: il limite è un campo che si scrive
 * sul posto, le altre due righe mostrano soltanto. Non usa `CommandRow` perché
 * il valore qui è un campo, e due delle righe hanno un nome che si tocca.
 *
 * ⚠️ Carica i dati da sé invece di riceverli dalla pagina, che è un server
 * component. I periodi di budget si calcolano sul fuso dell'UTENTE, e un server
 * component non lo conosce: su Vercel direbbe UTC. Solo qui, nel browser,
 * `clientClock()` restituisce l'orologio giusto.
 *
 * Dalla **Fase 24a** la card porta anche il *disponibile* — entrate del mese
 * meno uscite fisse — e il suggerimento dell'importo, che la 17a aveva
 * esplicitamente rimandato. Sta qui e non in una schermata a sé perché un
 * importo consigliato lontano dal campo che dovrebbe riempire è un numero che
 * non si può accettare con un tocco.
 */
export default function GlobalBudgetSection() {
	const { locale, t, currency } = useI18n();
	const [amount, setAmount] = useState("");
	/** valore confermato dal server: il confronto evita scritture inutili */
	const [current, setCurrent] = useState<number | null>(null);
	const [fixedOutflows, setFixedOutflows] = useState(0);
	/** `null` finché non letto: distingue "non lo so ancora" da "zero" */
	const [income, setIncome] = useState<number | null>(null);
	const [available, setAvailable] = useState<number | null>(null);
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	/** una lettura fallita NON è "nessun limite": senza distinguerle, il campo
	 *  mostrerebbe vuoto a chi un limite ce l'ha, e basterebbe scriverci sopra
	 *  per sostituirlo senza essersi accorti di nulla */
	const [loadFailed, setLoadFailed] = useState(false);
	/**
	 * ⚠️ Il tocco sul suggerimento arriva DOPO il blur del campo.
	 *
	 * Se hai scritto qualcosa nel campo e poi tocchi il suggerimento, il browser
	 * emette prima `blur` → `commit()`, che chiama `save()` e con `setSaving(true)`
	 * **disabilita il bottone**: il tocco viene ingoiato e viene salvato il valore
	 * DIGITATO invece di quello toccato — cioè l'opposto del gesto. Con tempi di
	 * flush diversi le due scritture si accavallano e il campo può mostrare un
	 * numero mentre il database ne contiene un altro.
	 *
	 * Il ref segna l'intenzione prima che il blur parta, e `commit()` gli cede il
	 * passo. Non è una preferenza di stile: due strade che scrivono lo stesso
	 * campo devono avere una precedenza dichiarata, non dedotta dall'ordine degli
	 * eventi del browser.
	 */
	const suggerimentoPremuto = useRef(false);
	/** Le due spiegazioni dietro un tocco (D5): chiuse a riposo, ognuna per sé. */
	const [explainFixed, setExplainFixed] = useState(false);
	const [explainAvailable, setExplainAvailable] = useState(false);
	const fixedNoteId = useId();
	const availableNoteId = useId();

	useEffect(() => {
		let cancelled = false;
		const clock = clientClock();

		/*
		 * ⚠️ `getAvailableThisMonth` porta ANCHE le uscite fisse, quindi ha preso
		 * il posto di `getFixedOutflows`: chiamarle entrambe avrebbe calcolato due
		 * volte lo stesso numero, in due richieste, nella stessa schermata.
		 */
		Promise.all([getGlobalBudget(clock), getAvailableThisMonth(clock)]).then(
			([budgetRes, availRes]) => {
				if (cancelled) return;

				// ⚠️ Una lettura fallita mostra `t.budget.readFailed` (vedi il render), non
				// il testo che torna dall'azione: quello è la frase generica, e il
				// motivo vero è già nel log del server (#124).
				if ("error" in budgetRes) {
					setLoadFailed(true);
					setError(budgetRes.error);
				} else {
					setCurrent(budgetRes.data);
					setAmount(budgetRes.data === null ? "" : formatAmountInput(budgetRes.data, locale));
				}

				if ("error" in availRes) {
					setLoadFailed(true);
					setError((prev) => prev ?? availRes.error);
				} else {
					setFixedOutflows(availRes.data.fixedOutflows);
					setIncome(availRes.data.income);
					setAvailable(availRes.data.available);
				}

				setLoading(false);
			},
		).catch((e) => {
			/*
			 * ⚠️ Senza questo ramo una server action che RIFIUTA — rete giù,
			 * eccezione non gestita a monte — lascia `loading` a `true` per
			 * sempre: campo disabilitato, le due righe ferme su "…", `loadFailed`
			 * mai alzato e nessun messaggio. Un'attesa che non finisce e non si
			 * spiega è la stessa classe già corretta nella Fase 21 (le server
			 * action dell'import senza `try/finally`) e nella 22.
			 */
			if (cancelled) return;
			// Il messaggio di un'eccezione non è una frase per l'utente: in
			// produzione Next lo sostituisce con un testo generico in inglese (#124).
			logClientError("[budget globale] lettura:", e);
			setLoadFailed(true);
			setError(t.budget.readFailed);
			setLoading(false);
		});

		return () => { cancelled = true; };
		// La frase cambia solo con la lingua, quindi non aggiunge riletture.
	}, [locale, t.budget.readFailed]);

	/** La scrittura vera, condivisa fra il campo e il suggerimento: due strade
	 *  per lo stesso effetto non possono avere due gestioni dell'errore. */
	async function save(parsed: number | null): Promise<boolean> {
		setSaving(true);
		setError(null);
		try {
			const res = await setBudget({
				categoryId: null,
				period: "mensile",
				amount: parsed,
				clock: clientClock(),
			});
			if ("error" in res) {
				setError(res.error);
				return false;
			}
			setCurrent(parsed);
			return true;
		} catch (e) {
			/*
			 * ⚠️ `try/finally` senza `catch` spegneva `saving` e basta: una
			 * promise rifiutata non arrivava mai a `setError`, quindi il tocco sul
			 * suggerimento non faceva niente **e non diceva niente**. È il difetto
			 * peggiore possibile qui — chi lo usa conclude che il comando non
			 * esista, non che sia rotto — ed è quello già registrato nella Fase 22
			 * per `crypto.randomUUID()`.
			 */
			logClientError("[budget globale] salvataggio:", e);
			setError(t.budget.saveFailed);
			return false;
		} finally {
			setSaving(false);
		}
	}

	/**
	 * Salva all'uscita dal campo, come le preferenze salvano al cambio della
	 * select: un bottone "Salva" per un solo numero è un passo in più che le
	 * altre righe di questa pagina non chiedono.
	 */
	async function commit() {
		// Il suggerimento ha la precedenza: vedi la nota su `suggerimentoPremuto`.
		if (suggerimentoPremuto.current) return;

		/*
		 * ⚠️ Lo stesso parser dei fogli (issue #119): prima era
		 * `Number(amount.replace(",", "."))`, che leggeva "1.200" — le migliaia
		 * italiane — come 1,2, e salvava un limite mille volte più basso.
		 */
		const input = parseAmountInput(amount, locale, currency);
		const unreadable = amountErrorMessage(input, t, locale, currency);
		if (unreadable) {
			setError(unreadable);
			return;
		}
		const parsed = input.status === "ok" ? input.value : null;

		if (parsed === current) return;
		if (parsed !== null && parsed <= 0) {
			setError(t.budget.amountMustBePositive);
			return;
		}

		await save(parsed);
	}

	const disabled = loading || saving || loadFailed;
	const negative = available !== null && available < 0;
	const symbol = currencySymbol(currency, locale);

	/*
	 * ⚠️ Il suggerimento è il disponibile stesso, con i centesimi che la riga
	 * sopra mostra: un comando che dichiara un numero e ne applica un altro era
	 * il difetto che qui ha portato all'euro intero per difetto, quando la card
	 * arrotondava. Ora la riga ha i centesimi, e il comando scrive
	 * esattamente ciò che dice. Un tetto non supera il disponibile: è lui.
	 * Si tronca ai decimali della VALUTA (`currencyDecimals`), per difetto: in
	 * yen 1787,50 diventa 1787, che il campo e `isStorableAmount` accettano e
	 * che non supera il disponibile. Il calcolo passa dai centesimi interi,
	 * per non troncare il rumore dei float.
	 *
	 * Compare quando il disponibile è positivo e diverso dal limite attuale
	 * (scheda di Impostazioni, 30f). Prima compariva solo senza un limite, per
	 * non invitare chi l'ha messo più basso ad alzarlo: il mockup approvato lo
	 * mostra anche con un limite, e la frase che lo accompagna lo dice, «È un
	 * tetto, non un consiglio».
	 */
	const step = 10 ** (2 - currencyDecimals(currency));
	const proposta = available === null ? 0 : (Math.floor(Math.round(available * 100) / step) * step) / 100;
	const suggestion =
		!loading && !loadFailed && proposta > 0 && (current === null || Math.round(current * 100) !== Math.round(proposta * 100))
			? proposta
			: null;

	/**
	 * Il valore mostrato a destra, con i due stati di lettura già gestiti.
	 *
	 * ⚠️ **Con i CENTESIMI**, contro l'abitudine del resto dell'app — che
	 * arrotonda all'euro (`formatMoney` ha `decimals = 0` di default). Le due
	 * righe sono i due addendi di una sottrazione che l'utente deve poter rifare
	 * a mente: arrotondate, mostravano «€ 52» e «€ 5856», che non tornano con le
	 * entrate. La riga «uscite fisse» della HOME resta a euro interi, ed è
	 * corretto: là è uno sguardo, qui è un conto.
	 *
	 * Il segno è il «−» tipografico davanti (`formatBalance`), come ogni importo.
	 */
	function readout(value: number) {
		if (loading) return "…";
		if (loadFailed) return "—";
		return formatBalance(value, locale, currency);
	}

	return (
		<>
			<div aria-busy={loading || saving}>
				<StoneGroup>
					{/*
						<label> e non <div>: così un tocco ovunque sulla riga porta il fuoco
						sul campo, che da solo sarebbe alto 44 dentro una riga da 68.
					*/}
					<label className="flex items-center gap-3.5 min-h-17 px-5 py-3 cursor-text">
						<span aria-hidden className="shrink-0 flex text-muted">
							<Gauge size={22} strokeWidth={1.5} />
						</span>
						<span className="flex-1 min-w-0 flex flex-col">
							{/* La parola del glossario («Spese variabili»): qui è il budget delle `spesa`, non degli abbonamenti. */}
							<span className="text-body font-medium truncate">{t.budget.variableSpending}</span>
							<span className="text-note text-muted truncate">{t.budget.limitPerMonth}</span>
						</span>
						{/*
							Il campo della v2 (§8) in una riga: 44 di altezza, raggio 12, anello
							(`field-ring`), simbolo davanti e cifra a destra. Il testo resta a 16
							anche sul computer (iOS zooma sotto). Senza un titolo suo: lo nomina
							`aria-label`.
						*/}
						<span
							className={`field-ring flex items-center gap-1.5 h-11 px-3 shrink-0 rounded-inner bg-field ${disabled ? "opacity-50" : ""}`}
						>
							<span className="text-body text-muted">{symbol}</span>
							<input
								type="text"
								inputMode={amountInputMode(currency)}
								placeholder={loading ? "…" : loadFailed ? "—" : t.budget.none}
								value={amount}
								disabled={disabled}
								onChange={(e) => {
									setAmount(e.target.value);
									setError(null);
								}}
								onBlur={commit}
								onKeyDown={(e) => {
									if (e.key === "Enter") e.currentTarget.blur();
								}}
								aria-label={t.budget.limitAriaLabel}
								className="w-20 min-w-0 h-full bg-transparent text-body text-right tabular-nums text-foreground placeholder:text-muted outline-none disabled:cursor-default"
							/>
						</span>
					</label>

					{/* Uscite fisse — sola lettura; il nome si tocca e apre la frase (D5). */}
					<div className="px-5 py-3">
						<div className="flex items-center gap-3.5 min-h-8">
							<span aria-hidden className="shrink-0 flex text-muted">
								<Repeat size={22} strokeWidth={1.5} />
							</span>
							<span className="flex-1 min-w-0">
								<ExplainTerm open={explainFixed} onToggle={() => setExplainFixed((o) => !o)} noteId={fixedNoteId}>
									{t.budget.fixedOutflows}
								</ExplainTerm>
							</span>
							<span className="shrink-0 text-body tabular-nums text-muted">{readout(fixedOutflows)}</span>
						</div>
						{explainFixed && (
							<p id={fixedNoteId} role="note" className="mt-2 ml-9 px-3 py-3 rounded-inner surface-stone text-note text-foreground">
								{t.budget.fixedOutflowsNote}
							</p>
						)}
					</div>

					{/*
						Disponibile — sola lettura (Fase 24a).

						⚠️ Il nome NON nomina lo stipendio: l'app non sa quale entrata lo
						sia, quindi somma tutte le entrate del mese. Vedi la nota su
						`getAvailableThisMonth()`.
					*/}
					<div className="px-5 py-3">
						<div className="flex items-center gap-3.5 min-h-8">
							<span aria-hidden className="shrink-0 flex text-muted">
								<Wallet size={22} strokeWidth={1.5} />
							</span>
							<span className="flex-1 min-w-0 flex flex-col items-start">
								<ExplainTerm
									open={explainAvailable}
									onToggle={() => setExplainAvailable((o) => !o)}
									noteId={availableNoteId}
								>
									{t.budget.available}
								</ExplainTerm>
								{/*
									⚠️ Con zero entrate registrate la sottrazione dà un numero negativo
									che è VERO ma si legge come un buco nei conti. Nei primi giorni
									del mese è invece il caso normale — lo stipendio non è ancora
									arrivato — e la frase lo dice: non è una spiegazione, è il motivo
									per cui il numero è negativo, quindi resta visibile.
								*/}
								{income === 0 && <span className="mt-1 text-note text-muted">{t.budget.availableNoIncome}</span>}
							</span>
							{/*
								⚠️ Negativo in inchiostro, non in accento pieno: `--ink-aka` sta
								sopra 4,5:1 anche in tema chiaro, `--color-aka` no. E il positivo
								resta NEUTRO — avere margine non è un merito da premiare in verde,
								è semplicemente quanto resta.
							*/}
							<span className={`shrink-0 text-body tabular-nums ${negative ? "text-aka-ink" : "text-muted"}`}>
								{available === null ? (loadFailed ? "—" : "…") : readout(available)}
							</span>
						</div>
						{explainAvailable && (
							<p id={availableNoteId} role="note" className="mt-2 ml-9 px-3 py-3 rounded-inner surface-stone text-note text-foreground">
								{t.budget.availableNote}
							</p>
						)}
					</div>
				</StoneGroup>
			</div>

			{suggestion !== null && (
				// Un comando secondario, non un oggetto: azione di testo e la frase sotto.
				<div className="mt-3 px-1">
					{/*
						⚠️ Il tocco sul suggerimento arriva DOPO il blur del campo: il ref
						segna l'intenzione prima che il blur parta (vedi `suggerimentoPremuto`).
						Gli eventi stanno sul contenitore perché `TextAction` non li espone:
						il puntatore che preme risale fin qui.
					*/}
					<div
						onPointerDown={() => {
							suggerimentoPremuto.current = true;
						}}
						// Se il dito parte dal bottone e poi scivola via il click non
						// arriva: senza questo, `commit()` resterebbe zittito per sempre.
						onPointerLeave={() => {
							suggerimentoPremuto.current = false;
						}}
					>
						<TextAction
							size="body"
							disabled={saving}
							onClick={() => {
								void (async () => {
									try {
										if (await save(suggestion)) setAmount(formatAmountInput(suggestion, locale));
									} finally {
										suggerimentoPremuto.current = false;
									}
								})();
							}}
						>
							{fill(t.budget.useAvailable, { amount: formatBalance(suggestion, locale, currency) })}
						</TextAction>
					</div>
					<p className="text-note text-muted">{t.budget.useAvailableHint}</p>
				</div>
			)}

			{/* Sotto il gruppo, nell'inchiostro aka: la lettura fallita e il salvataggio fallito. */}
			{error && (
				<p role="alert" className="mt-3 px-1 text-note text-aka-ink">
					{loadFailed ? t.budget.readFailed : error}
				</p>
			)}
		</>
	);
}
