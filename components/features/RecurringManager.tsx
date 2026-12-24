"use client";

import { useHydrated } from "@/components/UI/SheetLayer";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Pause, Play, Plus, Pencil } from "lucide-react";
import { TIPO_COLOR, TIPO_INK, formatDate } from "@/lib/transaction-utils";
import { RepeatIcon } from "@/lib/seichi-icons";
import CategoryIcon from "@/components/UI/CategoryIcon";
import ConfirmDialog from "@/components/UI/ConfirmDialog";
import EmptyState from "@/components/UI/EmptyState";
import { announce } from "@/components/UI/Announcer";
import { whenModalEntryGone } from "@/components/UI/useCloseOnBack";
import RecurringSheet from "./RecurringSheet";
import { useI18n } from "./I18nProvider";
import { useClientToday } from "./useClientNow";
import { formatMoney, lookup, plural } from "@/lib/i18n/format";
import { deleteRecurringRule, setRecurringActive } from "@/app/(main)/action";
import { useUIStore } from "@/store/useUIStore";
import { RULE_PARAM, ruleFromParam } from "@/lib/recurring";
import type { Locale } from "@/lib/i18n/config";
import type { RecurringRule } from "@/types";
import { logClientError } from "@/lib/client-errors";

function formatRuleAmount(r: RecurringRule, locale: Locale, currency: string) {
	const sign = r.type === "entrata" ? "+ " : "";
	return `${sign}${formatMoney(r.amount, { locale, currency, decimals: 2 })}`;
}

export default function RecurringManager({
	rules,
	openRuleParam,
}: {
	rules: RecurringRule[];
	/** #222 — `?regola=<id>`, così come arriva dall'URL: lo valida `ruleFromParam`. */
	openRuleParam?: string | string[];
}) {
	const router = useRouter();
	const { locale, t, currency } = useI18n();
	const today = useClientToday();
	const { openTransactionModal, transactionSavedAt } = useUIStore();
	const [pending, setPending] = useState<RecurringRule | null>(null);
	/*
	 * #222 — si arriva qui da «Modifica la ricorrenza» nel pannello di un
	 * movimento generato, con `?regola=<id>`: il pannello di quella regola è
	 * già aperto. Nell'inizializzatore e non in un effetto: montare È aprire,
	 * come per ogni pannello, e la pagina nasce già col pannello giusto. Un id
	 * che non è fra le regole dell'utente non apre niente.
	 */
	const [editing, setEditing] = useState<RecurringRule | null>(() =>
		ruleFromParam(openRuleParam, rules),
	);
	const hydrated = useHydrated();
	const [deleting, setDeleting] = useState(false);
	const [busyId, setBusyId] = useState<string | null>(null);
	// ⚠️ Gli errori ora si DICONO (#117). Prima un "riprendi" rifiutato — o
	// fallito — lasciava la regola in pausa senza una parola: un gesto che non
	// fa niente e non dice niente. Legato alla regola, perché la lista ne ha molte.
	const [toggleError, setToggleError] = useState<{ id: string; message: string } | null>(null);
	const [deleteError, setDeleteError] = useState<string | null>(null);

	/*
	 * #222 — chiuso il pannello, l'istruzione `?regola=` è eseguita e si toglie
	 * dall'URL: senza, ricaricare la pagina riaprirebbe la regola già chiusa.
	 *
	 * ⚠️ Dopo `whenModalEntryGone()`: il pannello toglie la propria voce con un
	 * `history.back()`, e una navigazione chiesta prima verrebbe scartata dal
	 * ritorno alla pagina sotto (react.md, «Per navigare dopo aver chiuso un
	 * pannello»; lo schema di `AccountSheet`).
	 *
	 * `router.replace` e non `history.replaceState`, per due ragioni:
	 * - una navigazione vera rilegge la pagina, mentre la `replaceState` di Next fa
	 *   un *restore* e basta. L'importo appena salvato la lista ce l'ha già, dalla
	 *   risposta dell'action: il `router.refresh()` chiesto da `RecurringSheet` può
	 *   essere stato scartato dalla chiusura (#328);
	 * - a pagina caricata da zero Next sostituisce `replaceState` in un suo
	 *   effetto: una chiamata nativa azzererebbe lo stato della voce (`__NA`).
	 * Il costo è una lettura della pagina in più, solo quando si è arrivati
	 * col parametro.
	 */
	async function closeEditing() {
		setEditing(null);
		if (!new URL(window.location.href).searchParams.has(RULE_PARAM)) return;
		await whenModalEntryGone();
		const url = new URL(window.location.href);
		url.searchParams.delete(RULE_PARAM);
		router.replace(url.pathname + url.search + url.hash, { scroll: false });
	}

	// Aggiorna la lista quando una ricorrenza viene creata dal modale transazione
	useEffect(() => {
		if (transactionSavedAt) router.refresh();
	}, [transactionSavedAt, router]);

	async function togglePause(r: RecurringRule) {
		setBusyId(r.id);
		setToggleError(null);
		try {
			const result = await setRecurringActive(r.id, !r.active);
			if (result.error) setToggleError({ id: r.id, message: result.error });
			else router.refresh();
		} catch (e) {
			logClientError("[ricorrenze] pausa:", e);
			setToggleError({ id: r.id, message: t.recurring.toggleFailed });
		} finally {
			setBusyId(null);
		}
	}

	function askDelete(r: RecurringRule) {
		setDeleteError(null);
		setPending(r);
	}

	async function confirmDelete() {
		if (!pending) return;
		setDeleting(true);
		setDeleteError(null);
		try {
			const result = await deleteRecurringRule(pending.id);
			if (result.error) {
				setDeleteError(result.error);
			} else {
				announce(t.announce.recurringDeleted);
				router.refresh();
				setPending(null);
			}
		} catch (e) {
			logClientError("[ricorrenze] eliminazione:", e);
			setDeleteError(t.recurring.deleteFailed);
		} finally {
			setDeleting(false);
		}
	}

	if (rules.length === 0) {
		return (
			<div className="flex-1 flex items-center justify-center py-16">
				<EmptyState
					title={t.recurring.emptyTitle}
					description={t.recurring.emptyDescription}
					actionLabel={t.recurring.addAction}
					onAction={() => openTransactionModal(true)}
				/>
			</div>
		);
	}

	return (
		<div className="flex-1 flex flex-col">
			<p className="text-[12.5px] text-muted mb-4">
				{plural(t.recurring.count, rules.length, locale)}
			</p>

			<div className="flex flex-col gap-2.5">
				{rules.map((r) => {
					// `color` per pastiglia e icona, `ink` per l'importo: è l'unico
					// numero della riga e in chiaro l'accento lo lascerebbe a ~3,4:1.
					const color = TIPO_COLOR[r.type];
					const ink = TIPO_INK[r.type];
					return (
						<div key={r.id}>
						<div
							className="rounded-[22px] px-4 py-3.5 bg-card card-shadow-ring"
							style={{ opacity: r.active ? 1 : 0.6 }}
						>
							<div className="flex items-start gap-3">
								<span
									className="w-9.5 h-9.5 rounded-[13px] flex items-center justify-center shrink-0"
									style={{ background: `color-mix(in srgb, ${color} 13%, transparent)`, color }}
								>
									{/* Una regola può non avere categoria: allora dice che si ripete. */}
									{r.categories ? <CategoryIcon name={r.categories.icon} size={17} /> : <RepeatIcon size={17} strokeWidth={1.5} />}
								</span>
								<div className="flex-1 min-w-0">
									<div className="flex items-center justify-between gap-2">
										<span className="text-[13.5px] font-semibold truncate">
											{r.categories?.name ?? t.types[r.type as keyof typeof t.types]}
										</span>
										<span className="text-[13.5px] font-semibold whitespace-nowrap" style={{ color: ink }}>
											{formatRuleAmount(r, locale, currency)}
										</span>
									</div>
									<div className="flex items-center gap-1.5 mt-1">
										<span className="text-[11px] font-semibold" style={{ color: "var(--ink-murasaki)" }}>
											{lookup(t.frequencies, r.frequency, (f) => f.recur, r.frequency)}
										</span>
										<span className="w-0.75 h-0.75 rounded-full bg-muted/50" />
										<span className="text-[11px] text-muted">
											{r.active ? formatDate(r.next_run, locale, today) : t.recurring.paused}
										</span>
									</div>
								</div>
							</div>

							{/*
								issue #69 — solo espansione VERTICALE (-my-3.5 py-3.5), mai
								orizzontale: Pausa/Modifica sono adiacenti con appena gap-4
								(16px) fra loro, e allargare anche di lato le farebbe
								sovrapporre. In verticale c'è spazio in entrambe le direzioni
								(sopra: riga non interattiva; sotto: padding della card + gap
								prima della prossima) — qui l'area toccabile arriva a 44px
								senza toccare nient'altro.
							*/}
							<div className="flex items-center gap-4 mt-2.5 pt-2.5 border-t border-subtle">
								<button
									onClick={() => togglePause(r)}
									disabled={busyId === r.id}
									className="-my-3.5 py-3.5 flex items-center gap-1.5 text-[11.5px] text-secondary active:opacity-70 disabled:opacity-50"
								>
									{r.active ? <Pause size={12} /> : <Play size={12} />}
									{r.active ? t.recurring.pause : t.recurring.resume}
								</button>
								<button
									onClick={() => setEditing(r)}
									className="-my-3.5 py-3.5 flex items-center gap-1.5 text-[11.5px] text-secondary active:opacity-70"
								>
									<Pencil size={12} />
									{t.recurring.edit}
								</button>
								<span className="flex-1" />
								<button
									onClick={() => askDelete(r)}
									className="-my-3.5 py-3.5 text-[11.5px] active:opacity-70"
									style={{ color: "var(--ink-aka)" }}
								>
									{t.recurring.delete}
								</button>
							</div>
						</div>
						{/* FUORI dalla card: una regola in pausa è al 60% di opacità, e
						    l'avviso — che compare proprio su "riprendi", cioè su una
						    regola in pausa — ne usciva sbiadito come un testo disattivato. */}
						{toggleError?.id === r.id && (
							<p role="alert" className="mt-2 mx-4 text-[11.5px] leading-snug text-aka-ink">
								{toggleError.message}
							</p>
						)}
						</div>
					);
				})}
			</div>

			<div className="flex-1" />

			<button
				onClick={() => openTransactionModal(true)}
				className="w-full py-4 mt-4 rounded-2xl btn-primary font-semibold flex items-center justify-center gap-2"
			>
				<Plus size={16} strokeWidth={2} />
				{t.recurring.addAction}
			</button>

			{/* Montato solo quando c'è una regola: è il montaggio a dare al form uno
			    stato pulito, letto dalla regola stessa. La `key` copre il passaggio
			    da una regola all'altra senza chiudere in mezzo. */}
			{hydrated && editing && (
				<RecurringSheet key={editing.id} rule={editing} onClose={closeEditing} />
			)}

			{pending && (
				<ConfirmDialog title={t.recurring.deleteTitle} onClose={() => setPending(null)}>
					<p className="text-[13px] text-muted leading-relaxed mb-5">
						{t.recurring.deleteBody}
					</p>
					{deleteError && (
						<p role="alert" className="-mt-2 mb-4 text-[12.5px] leading-snug text-aka-ink">
							{deleteError}
						</p>
					)}
					<div className="flex gap-2.5">
						<button
							onClick={() => setPending(null)}
							className="flex-1 py-3 rounded-2xl text-sm font-semibold bg-control ring-border press"
						>
							{t.common.cancel}
						</button>
						<button
							onClick={confirmDelete}
							disabled={deleting}
							className="flex-1 py-3 rounded-2xl text-sm font-semibold disabled:opacity-50 press"
							// `--on-accent`, non "#fff": vedi CLAUDE.md, Fase 18.
							style={{ background: "var(--color-aka)", color: "var(--on-accent)" }}
						>
							{deleting ? t.common.deleting : t.common.delete}
						</button>
					</div>
				</ConfirmDialog>
			)}
		</div>
	);
}
