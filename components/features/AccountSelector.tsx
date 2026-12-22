"use client";

import { createContext, useContext, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, Check, ArrowRight } from "lucide-react";
import HideableAmount from "@/components/features/HideableAmount";
import { useI18n } from "@/components/features/I18nProvider";
import { useDismissLayer } from "@/components/UI/useDialog";
import { formatMoney, plural } from "@/lib/i18n/format";
import { formatBalance } from "@/lib/transaction-utils";
import { saldoContiAttivi } from "@/lib/totals";
import { accountColor, accountTypeLabel, activeAccounts, rememberAccount } from "@/lib/accounts";
import Chip from "@/components/UI/Chip";
import MenuSurface from "@/components/UI/MenuSurface";
import type { AccountWithBalance } from "@/types";

interface AccountSelectorProps {
	accounts: AccountWithBalance[];
	/** null = tutti i conti. La fonte è il server: search param, o cookie. */
	selectedId: string | null;
	/**
	 * La pagina su cui riatterrare dopo la scelta. Il selettore filtra *questa*
	 * schermata, non necessariamente la home.
	 */
	basePath?: string;
}

/**
 * Chi naviga al posto del selettore, dove il conto non è l'unica scelta della
 * pagina (30j): in Analisi l'indirizzo porta anche il periodo, e lo scrive
 * `AnalyticsFrame`, che conosce tutti e due anche mentre la pagina nuova è in
 * arrivo. Con l'indirizzo scritto qui, scegliendo un conto subito dopo un
 * periodo si tornava al periodo di prima.
 *
 * ⚠️ Un contesto e non una prop: il selettore lo monta un server component, e
 * una prop funzione fa fallire la serializzazione RSC — l'errore che `tsc` e
 * `next build` non vedono e che compare solo aprendo la pagina (Fase 19).
 */
export const AccountNavigation = createContext<((id: string | null) => void) | null>(null);

/**
 * Il selettore "Tutti i conti" in cima alla home.
 *
 * Fa due lavori che il mockup tiene insieme deliberatamente: filtra i totali
 * della home **e** mostra i saldi dei conti. Il secondo è ciò che lo rende anche
 * l'ingresso alla pagina conti — un elenco di saldi senza un modo per aprirli
 * sarebbe un vicolo cieco, e la bottom nav è già a quattro voci più il FAB.
 *
 * ⚠️ La selezione vive nell'URL (`?conto=<id>`), non in uno stato locale: i
 * totali li calcola un server component e devono essere ricalcolati dal server.
 * Uno stato client avrebbe richiesto di spostare il fetch nel browser, cioè di
 * disfare il lavoro di `dashboard_totals`.
 *
 * ⚠️ Il pannello si MONTA, non si nasconde (regola del progetto): niente prop
 * `isOpen` con un `return null` dentro, o lo stato sopravviverebbe alla chiusura
 * e andrebbe riazzerato a mano in un effetto.
 */
export default function AccountSelector({
	accounts,
	selectedId,
	basePath = "/",
}: AccountSelectorProps) {
	const { locale, t } = useI18n();
	const router = useRouter();
	const navigate = useContext(AccountNavigation);
	const [open, setOpen] = useState(false);
	const triggerRef = useRef<HTMLButtonElement>(null);

	// #165 — Esc chiude l'elenco e riporta il fuoco sul chip.
	useDismissLayer(open, () => {
		setOpen(false);
		triggerRef.current?.focus();
	});

	// Gli archiviati restano fuori dal selettore: sono conti che non ricevono più
	// movimenti, e proporli come filtro suggerirebbe il contrario. Restano
	// leggibili nella pagina conti, dove la domanda è un'altra.
	const selectable = activeAccounts(accounts);
	/*
	 * ⚠️ Il conto selezionato si cerca fra TUTTI, non fra i selezionabili.
	 *
	 * Archiviando il conto su cui si è filtrati, `selectable` non lo contiene
	 * più: il chip tornava a dire "Tutti i conti" e la spunta finiva su quella
	 * riga, mentre la pagina restava filtrata su quel conto. Etichetta e dati che
	 * si contraddicono — lo stesso difetto già corretto sui movimenti recenti.
	 * Resta scegliibile solo ciò che è attivo; resta LEGGIBILE ciò che è
	 * selezionato.
	 */
	const selected = accounts.find((a) => a.id === selectedId) ?? null;

	function choose(id: string | null) {
		setOpen(false);

		/*
		 * ⚠️ Il cookie si scrive PRIMA della navigazione, e l'ordine conta: la
		 * pagina di destinazione è un server component, quindi legge i cookie
		 * della richiesta che `router.push` sta per fare. Scrivendolo dopo, il
		 * primo render userebbe ancora il valore vecchio.
		 *
		 * Scegliere "Tutti i conti" CANCELLA la memoria invece di lasciarla
		 * ferma: altrimenti tornando in home dalla bottom nav — che punta a `/`
		 * senza parametri — il cookie riapplicherebbe il conto appena
		 * deselezionato, e l'unico modo di vedere tutto sarebbe restare sulla
		 * schermata senza mai uscirne.
		 */
		rememberAccount(id);

		if (navigate) return navigate(id);
		// `?conto=` sparisce del tutto per "tutti i conti": un parametro vuoto
		// nell'URL è rumore, e il cookie che batterebbe è appena stato cancellato.
		router.push(id ? `${basePath}?conto=${id}` : basePath);
	}

	return (
		<div className="relative">
			{/*
				Il chip della v2 (§8, Fase 30b): 36 di altezza, 44 di bersaglio,
				testo da 14, con il pallino del colore del conto quando ne è scelto
				uno. Lo stesso in home, in Analisi e in Investimenti (#170).
				`relative` e `z-50` da aperto: sopra il velo della tendina.
			*/}
			<Chip
				ref={triggerRef}
				onClick={() => setOpen((o) => !o)}
				aria-expanded={open}
				dot={selected ? accountColor(selected.type, selected.color) : undefined}
				trailing={<ChevronDown size={16} strokeWidth={1.75} aria-hidden />}
				className={`relative font-medium ${open ? "z-50" : ""}`}
			>
				{selected ? selected.name : t.accounts.all}
			</Chip>

			{open && (
				// ⚠️ I livelli (issue #81) li tiene `MenuSurface`: materiale, vetro, contenuto.
				<MenuSurface
					anchor={triggerRef}
					veil={{
						className: "fixed inset-0 z-40 bg-black/35 backdrop-blur-[1.5px]",
						onClose: () => setOpen(false),
						label: t.common.close,
					}}
					className="absolute left-0 top-full mt-2 z-50 w-[min(20rem,calc(100vw-2.5rem))]"
					radius="rounded-3xl"
					surface="modal-shadow-ring"
					glass="backdrop-blur-2xl"
					glassStyle={{ background: "color-mix(in srgb, var(--color-deep) 94%, transparent)" }}
				>
						<div>
							<AccountRow
								label={t.accounts.all}
								sublabel={plural(t.accounts.activeCount, selectable.length, locale)}
								amount={saldoContiAttivi(accounts)}
								active={selected === null}
								onClick={() => choose(null)}
								locale={locale}
							/>

							<div className="h-px bg-subtle mx-4" />

							{selectable.map((a) => (
								<AccountRow
									key={a.id}
									label={a.name}
									sublabel={accountTypeLabel(a.type, t)}
									amount={a.balance}
									active={a.id === selected?.id}
									onClick={() => choose(a.id)}
									locale={locale}
								/>
							))}

							<Link
								href="/conti"
								onClick={() => setOpen(false)}
								className="flex items-center justify-between px-4 py-3.5 border-t border-subtle text-xs font-semibold text-ao-ink"
							>
								{t.accounts.manage}
								<ArrowRight size={14} />
							</Link>
						</div>
				</MenuSurface>
			)}
		</div>
	);
}

function AccountRow({
	label,
	sublabel,
	amount,
	active,
	onClick,
	locale,
}: {
	label: string;
	sublabel: string;
	amount: number;
	active: boolean;
	onClick: () => void;
	locale: Parameters<typeof formatMoney>[1]["locale"];
}) {
	const { currency } = useI18n();
	return (
		<button
			onClick={onClick}
			className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left"
		>
			<span className="min-w-0">
				<span className="flex items-center gap-1.5">
					<span className="text-sm font-medium text-foreground truncate">{label}</span>
					{active && <Check size={13} className="shrink-0 text-ao-ink" />}
				</span>
				<span className="block text-[11px] text-muted">{sublabel}</span>
			</span>
			{/* Anche qui l'occhio della home copre i saldi (Fase 30b). */}
			<span className="text-sm font-semibold text-foreground shrink-0">
				<HideableAmount value={formatBalance(amount, locale, currency)} />
			</span>
		</button>
	);
}
