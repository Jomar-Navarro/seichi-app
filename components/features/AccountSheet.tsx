"use client";

import { useEffect, useId, useState } from "react";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import {
	canDeleteAccount,
	createAccount,
	deleteAccount,
	setAccountArchived,
	updateAccount,
} from "@/app/(main)/conti/actions";
import { useI18n } from "./I18nProvider";
import BottomSheetShell from "@/components/UI/BottomSheetShell";
import Button from "@/components/UI/Button";
import Chip, { ChipRow } from "@/components/UI/Chip";
import Field from "@/components/UI/Field";
import TextAction from "@/components/UI/TextAction";
import { announce } from "@/components/UI/Announcer";
import { whenModalEntryGone } from "@/components/UI/useCloseOnBack";
import { currencySymbol } from "@/lib/i18n/format";
import { ACCOUNT_TYPE_ICON, accountTypeLabel } from "@/lib/accounts";
import { ACCOUNT_TYPES, type AccountTypeId, type AccountWithBalance } from "@/types";
import {
	amountErrorMessage,
	formatAmountInput,
	hasMinusSign,
	parseAmountInput,
	toggleAmountSign, amountInputMode } from "@/lib/amount";

/**
 * ⚠️ Nessuna prop `isOpen`: il pannello si MONTA, non si nasconde. È il
 * chiamante a decidere (`{open && <AccountSheet …/>}`), e montare È
 * l'azzeramento — gli inizializzatori di `useState` leggono `account` e non
 * serve nessun effetto che riscriva gli stati a ogni apertura. Regola del
 * progetto, vedi `GoalSheet` per il difetto che l'ha prodotta.
 */
interface AccountSheetProps {
	account: AccountWithBalance | null;
	/**
	 * Se "archivia" va offerto: l'ultimo conto attivo non si archivia. `false`
	 * mette al posto del comando la ragione; `undefined` (non si sa ancora)
	 * offre il comando, e se è l'ultimo il server lo rifiuta con la stessa frase:
	 * una frase falsa per mezzo secondo sarebbe peggio.
	 */
	canArchive: boolean | undefined;
	onClose: () => void;
}

/**
 * I colori proponibili. Sono gli accenti del design system, ma qui NON hanno il
 * loro significato finanziario: su un conto il blu non vuol dire "investimento",
 * vuol dire "blu". Che siano scegliibili a mano è la prova che non decidono
 * niente — vedi `lib/accounts.ts`.
 */
const COLOR_CHOICES = [
	{ value: "var(--color-ao)", key: "blue" },
	{ value: "var(--color-midori)", key: "green" },
	{ value: "var(--color-kin)", key: "gold" },
	{ value: "var(--color-murasaki)", key: "purple" },
	{ value: "var(--color-aka)", key: "red" },
] as const;

export default function AccountSheet({ account, canArchive, onClose }: AccountSheetProps) {
	const { locale, t, currency } = useI18n();
	const titleId = useId();
	const router = useRouter();

	const [name, setName] = useState(() => account?.name ?? "");
	/*
	 * ⚠️ "corrente" solo per un conto NUOVO. Su uno esistente si tiene il suo
	 * tipo, `null` compreso: `accounts.type` è nullable per progetto, e il
	 * ripiego (`ACCOUNT_ICON_FALLBACK`, `t.accounts.typeless`) esiste apposta.
	 * Col default incondizionato, aprire un conto senza tipo per correggere un
	 * refuso nel nome gli assegnava "Corrente" al salvataggio — cambiando icona
	 * ed etichetta senza che l'utente avesse toccato quel campo, e senza un
	 * comando per tornare indietro.
	 */
	const [type, setType] = useState<AccountTypeId | null>(() =>
		account ? account.type : "corrente",
	);
	const [color, setColor] = useState<string | null>(() => account?.color ?? null);
	const [initialBalance, setInitialBalance] = useState(() =>
		account ? formatAmountInput(account.initial_balance, locale) : "",
	);
	const [submitted, setSubmitted] = useState(false);
	const [loading, setLoading] = useState(false);
	/**
	 * Il rifiuto del server, accanto al comando che l'ha avuto (scheda §4): un
	 * «non si può archiviare» sotto «Salva conto» parlerebbe del gesto sbagliato.
	 */
	const [serverError, setServerError] = useState<{ at: "save" | "archive" | "delete"; text: string } | null>(null);
	const [confirmArchive, setConfirmArchive] = useState(false);
	/**
	 * Se questo conto è eliminabile — issue #62. `false` finché non si sa: un
	 * "Elimina" mostrato per un istante e poi ritirato sarebbe peggio di un
	 * mezzo secondo senza, perché insegna a non fidarsi dei comandi che
	 * compaiono in questo foglio.
	 */
	const [canDelete, setCanDelete] = useState(false);
	const [confirmDelete, setConfirmDelete] = useState(false);

	/*
	 * Una query sola, all'apertura del foglio — non a ogni riga della lista
	 * `/conti`. Vedi la nota su `canDeleteAccount()` per il perché.
	 */
	useEffect(() => {
		if (!account) return;
		let cancelled = false;
		canDeleteAccount(account.id).then((res) => {
			if (cancelled) return;
			setCanDelete("data" in res ? res.data : false);
		});
		return () => { cancelled = true; };
	}, [account]);

	const nameError = submitted && !name.trim();
	// Il saldo iniziale può essere NEGATIVO — una carta di credito ha giacenza
	// negativa — quindi si controlla solo che sia un numero, non il segno.
	//
	// ⚠️ Vuoto vale 0 (il segnaposto lo dice), ILLEGGIBILE no. Con
	// `type="number"` erano la stessa cosa: il browser consegnava "" per
	// "2.400,50", e in modifica il saldo iniziale vero veniva sovrascritto con
	// zero, spostando il saldo del conto di 2400 € senza un errore (issue #119).
	const balanceInput = parseAmountInput(initialBalance, locale, currency, { allowNegative: true });
	const parsedBalance =
		balanceInput.status === "ok" ? balanceInput.value : balanceInput.status === "empty" ? 0 : null;
	const balanceError = submitted && parsedBalance === null;
	const balanceErrorText = amountErrorMessage(balanceInput, t, locale, currency);

	const typeLabelId = useId();
	const colorLabelId = useId();

	async function handleSubmit() {
		setSubmitted(true);
		if (!name.trim() || parsedBalance === null) return;

		setLoading(true);
		setServerError(null);
		const payload = {
			name: name.trim(),
			type,
			color,
			initialBalance: parsedBalance,
		};

		try {
			const result = account
				? await updateAccount(account.id, payload)
				: await createAccount(payload);
			if ("error" in result && result.error) {
				setServerError({ at: "save", text: result.error });
				return;
			}
			announce(t.announce.accountSaved);
			router.refresh();
			onClose();
		} finally {
			setLoading(false);
		}
	}

	async function handleArchive() {
		if (!account) return;
		if (!confirmArchive) {
			setConfirmArchive(true);
			return;
		}
		setLoading(true);
		setServerError(null);
		try {
			const result = await setAccountArchived(account.id, true);
			if ("error" in result && result.error) {
				setServerError({ at: "archive", text: result.error });
				/*
				 * ⚠️ Si torna a "Archivia": la conferma è stata data e RESPINTA, e
				 * lasciarla accesa mostrerebbe due messaggi contraddittori insieme —
				 * l'errore che dice "non si può" sopra la riga che spiega cosa
				 * succede archiviando. Il rifiuto ha una causa rimediabile (spostare
				 * o mettere in pausa le ricorrenti), quindi il gesto va ricominciato
				 * dopo averla rimossa, non riconfermato a vuoto.
				 */
				setConfirmArchive(false);
				return;
			}
			announce(t.announce.accountArchived);
			router.refresh();
			onClose();
		} finally {
			setLoading(false);
		}
	}

	/**
	 * ⚠️ Dopo un'eliminazione riuscita si torna SEMPRE a `/conti`, non solo
	 * `router.refresh()`. Il foglio può essere stato aperto dalla lista (dove
	 * si è già lì) o da `/conti/[id]` (che interrogherebbe un conto appena
	 * sparito): la destinazione giusta è la stessa in entrambi i casi, quindi
	 * non serve che questo componente sappia da dove è stato aperto.
	 *
	 * ⚠️⚠️ E si naviga solo DOPO che la chiusura ha tolto la voce del foglio
	 * dalla cronologia (#122) — vedi `whenModalEntryGone`. Con `push` subito
	 * dopo `onClose()`, il ritorno alla pagina sotto annullava la navigazione:
	 * il difetto è nato quando `useCloseOnBack` è entrato in `BottomSheetShell`,
	 * dopo il collaudo della #62. `replace` e non `push`: la voce che si
	 * sostituisce è l'estratto del conto eliminato, che dietro il tasto
	 * indietro non deve restare. Niente `refresh()`: la navigazione rilegge
	 * `/conti` da sé, anche dalla lista, dove l'URL non cambia.
	 */
	async function handleDelete() {
		if (!account) return;
		if (!confirmDelete) {
			setConfirmDelete(true);
			return;
		}
		setLoading(true);
		setServerError(null);
		try {
			const result = await deleteAccount(account.id);
			if ("error" in result && result.error) {
				setServerError({ at: "delete", text: result.error });
				setConfirmDelete(false);
				return;
			}
			announce(t.announce.accountDeleted);
			onClose();
			await whenModalEntryGone();
			router.replace("/conti");
		} finally {
			setLoading(false);
		}
	}

	const errorAt = (at: "save" | "archive" | "delete") =>
		serverError?.at === at ? (
			<p role="alert" className="text-note text-aka-ink">
				{serverError.text}
			</p>
		) : null;

	return (
		<BottomSheetShell onClose={onClose} titleId={titleId} material="v2">
			{/* Titolo a sinistra, chiusura a destra (v2 §8), come il pannello del movimento. */}
			<div className="flex items-center gap-1 shrink-0">
				<h2 id={titleId} className="flex-1 min-w-0 text-section">
					{account ? t.accounts.editTitle : t.accounts.newTitle}
				</h2>
				<button
					type="button"
					onClick={onClose}
					aria-label={t.common.close}
					className="w-11 h-11 -mr-3 shrink-0 flex items-center justify-center rounded-full text-foreground cursor-pointer active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
				>
					<X size={20} strokeWidth={1.75} />
				</button>
			</div>

			<div className="mt-3 flex flex-col gap-6">
				<Field
					label={t.accounts.name}
					placeholder={t.accounts.namePlaceholder}
					value={name}
					maxLength={50}
					onChange={(e) => setName(e.target.value)}
					error={nameError ? t.accounts.errors.nameRequired : undefined}
				/>

				{/*
					Tipo, decorativo: sceglie icona ed etichetta, nient'altro (Fase 20a).
					Chip con l'icona al tratto, una scelta esclusiva: il pattern dei
					radio di `ChipRow`. Un conto senza tipo (la colonna è nullable) non
					ha nessun chip scelto, e resta senza finché non se ne tocca uno.
				*/}
				<div className="flex flex-col gap-2">
					<p id={typeLabelId} className="text-note font-medium text-foreground">
						{t.accounts.type}
					</p>
					<ChipRow role="radiogroup" aria-labelledby={typeLabelId}>
						{ACCOUNT_TYPES.map((id) => {
							const TypeIcon = ACCOUNT_TYPE_ICON[id];
							return (
								<Chip
									key={id}
									role="radio"
									aria-checked={type === id}
									selected={type === id}
									onClick={() => setType(id)}
								>
									<TypeIcon size={16} strokeWidth={1.5} />
									{accountTypeLabel(id, t)}
								</Chip>
							);
						})}
					</ChipRow>
				</div>

				{/*
					Colore, facoltativo: senza una scelta il conto prende il colore del
					suo tipo. La scelta la dice un anello nell'inchiostro principale
					attorno alla pastiglia, e un secondo tocco la toglie.
					⚠️ L'`aria-label` è il NOME del colore, non il token: un bottone
					senza testo ha come nome solo quello, e «var(--color-ao)» non è una
					parola.
				*/}
				<div className="flex flex-col gap-1">
					<p id={colorLabelId} className="text-note font-medium text-foreground">
						{t.accounts.color}
					</p>
					<div role="group" aria-labelledby={colorLabelId} className="flex gap-1 -ml-1.5">
						{COLOR_CHOICES.map(({ value, key }) => {
							const chosen = color === value;
							return (
								<button
									key={key}
									type="button"
									onClick={() => setColor(chosen ? null : value)}
									aria-label={t.accounts.colors[key]}
									aria-pressed={chosen}
									className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-foreground"
								>
									<span
										aria-hidden
										className={`w-10 h-10 rounded-full flex items-center justify-center ${
											chosen ? "shadow-[inset_0_0_0_2px_var(--text-primary)]" : ""
										}`}
									>
										{/* Il colore di un conto è un dato, non un token di classe. */}
										<span className="w-8 h-8 rounded-full" style={{ background: value }} />
									</span>
								</button>
							);
						})}
					</div>
				</div>

				{/*
					Saldo iniziale.
					⚠️ Il segnaposto è "0" e non "0,00": la virgola decimale è
					italiana, in en-GB il separatore è il punto. Un segnaposto scritto
					a mano è testo cablato quanto una frase intera.
					⚠️ In modifica il campo RESTA, e la frase sotto cambia per dire cosa
					fa: senza, un refuso sarebbe irreparabile (Fase 20a).
				*/}
				<Field
					label={t.accounts.initialBalance}
					inputMode={amountInputMode(currency)}
					placeholder="0"
					value={initialBalance}
					onChange={(e) => setInitialBalance(e.target.value)}
					error={balanceError && balanceErrorText ? balanceErrorText : undefined}
					hint={account ? t.accounts.initialBalanceEditHint : t.accounts.initialBalanceHint}
					leading={
						<span className="flex items-center gap-2">
							{/*
								#175 — il tastierino decimale di iOS non ha il meno: senza questo
								comando un conto in rosso (una carta di credito) non si apriva
								dal telefono. Un interruttore, con lo stato in `aria-pressed`,
								a sinistra come il segno che scrive.

								`onPointerDown` + `preventDefault` tiene il fuoco nel campo: sul
								telefono la tastiera resta aperta. Il gesto vero è `onClick`, che
								vale anche da tastiera (react.md).
							*/}
							<button
								type="button"
								onPointerDown={(e) => e.preventDefault()}
								onClick={() => setInitialBalance((v) => toggleAmountSign(v))}
								aria-label={t.accounts.negativeBalance}
								aria-pressed={hasMinusSign(initialBalance)}
								className="w-11 h-11 -ml-3 shrink-0 rounded-inner flex items-center justify-center text-body font-medium text-muted cursor-pointer aria-pressed:text-foreground aria-pressed:surface-selected focus-visible:outline-2 focus-visible:outline-foreground"
							>
								±
							</button>
							{currencySymbol(currency, locale)}
						</span>
					}
				/>
			</div>

			<div className="mt-6 flex flex-col gap-3">
				{errorAt("save")}
				<Button onClick={handleSubmit} disabled={loading} className="w-full">
					{loading ? t.accounts.saving : t.accounts.save}
				</Button>
			</div>

			{/*
				Le azioni sul conto, solo in modifica: azioni di testo, mai bottoni
				pieni (scheda §4).
			*/}
			{account && (
				<div className="mt-6 flex flex-col items-start gap-1">
					{/*
						⚠️ "Archivia", mai rosso: archiviare non perde niente e si annulla
						con «Riattiva» (v2 §6). Un conto con storico non si cancella:
						`transactions.account_id` è `on delete no action` apposta.
						Sull'ultimo conto attivo, al posto del comando la ragione: ogni
						movimento deve appartenere a un conto. Prima era un bottone spento
						con la frase sotto; la frase da sola dice entrambe le cose.
					*/}
					{!account.archived &&
						(canArchive !== false ? (
							<>
								<TextAction size="body" onClick={handleArchive} disabled={loading} className="-ml-1 px-1">
									{confirmArchive ? t.accounts.archiveConfirm : t.accounts.archive}
								</TextAction>
								{confirmArchive && <p className="text-note text-muted">{t.accounts.archiveBody}</p>}
								{errorAt("archive")}
							</>
						) : (
							<p className="text-note text-muted">{t.accounts.errors.lastAccount}</p>
						))}

					{/*
						⚠️ "Elimina", ROSSO, e solo a zero movimenti (#62): lì `on delete no
						action` non ha niente da proteggere, ma eliminare non si annulla.
						Indipendente da `account.archived`: un conto archiviato e vuoto è
						anzi il caso reale per cui esiste.
					*/}
					{canDelete && (
						<>
							<TextAction
								size="body"
								tone="danger"
								onClick={handleDelete}
								disabled={loading}
								className="-ml-1 px-1"
							>
								{confirmDelete ? t.accounts.deleteConfirm : t.accounts.delete}
							</TextAction>
							{confirmDelete && <p className="text-note text-muted">{t.accounts.deleteBody}</p>}
							{errorAt("delete")}
						</>
					)}
				</div>
			)}
		</BottomSheetShell>
	);
}
