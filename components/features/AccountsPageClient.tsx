"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AccountSheet from "./AccountSheet";
import AccountsTrips from "./AccountsTrips";
import EmptyState from "@/components/UI/EmptyState";
import PageHeader from "@/components/UI/PageHeader";
import SectionTitle from "@/components/UI/SectionTitle";
import TextAction from "@/components/UI/TextAction";
import { GlassCard, StoneGroup } from "@/components/UI/Surface";
import { ListRow } from "@/components/UI/List";
import { ExplainLabel, HeroAmount } from "@/components/UI/HeroFigure";
import { announce } from "@/components/UI/Announcer";
import { useI18n } from "./I18nProvider";
import { plural } from "@/lib/i18n/format";
import { formatBalance } from "@/lib/transaction-utils";
import { ACCOUNT_ICON_FALLBACK, ACCOUNT_TYPE_ICON, accountColor, activeAccounts, balanceNote, isOwnAccount } from "@/lib/accounts";
import { saldoContiAttivi } from "@/lib/totals";
import type { TripSummary } from "@/lib/trips";
import { logClientError } from "@/lib/client-errors";
import { setAccountArchived } from "@/app/(main)/conti/actions";
import type { AccountWithBalance } from "@/types";

interface AccountsPageClientProps {
	accounts: AccountWithBalance[];
	/** I viaggi (#305); `null` = la lettura è fallita. */
	trips: TripSummary[] | null;
	/**
	 * La lista accanto al conto, da 1280 (#261, `AccountsRail`): il titolo
	 * scende a `h2` (il conto ha il suo `h1`) e gli id hanno un prefisso, perché
	 * in `/conti` la lista della pagina resta nel DOM, nascosta.
	 */
	rail?: boolean;
	/** Il conto aperto accanto alla lista: la sua riga ha il fondo della voce attiva. */
	currentId?: string | null;
}

/**
 * `/conti` sulla v2 (Fase 30e, scheda `docs/design/schede/conti.md`): dove sta
 * il denaro.
 *
 * - **Il vetro** (D12) ha il saldo dei conti attivi, con l'etichetta e la
 *   spiegazione della home (D5): è lo stesso numero, dalla stessa funzione
 *   (`saldoContiAttivi`).
 * - **I conti** sono righe di un gruppo di pietra, la stessa riga dei movimenti
 *   (D3): icona del tipo nel colore del conto (D16), nome, saldo neutro.
 *   Toccarne una apre il conto, e lì stanno «Modifica» e «Archivia».
 * - **Gli archiviati** stanno in una sezione loro, con «Riattiva» in chiaro.
 *
 * ⚠️ Niente swipe (D15). Fino alla 30e una riga si trascinava e scopriva
 * Modifica e Archivia, e sul computer il vassoio usciva al passaggio del mouse:
 * l'unica riga dell'app con un comando che si trova solo con un gesto da
 * scoprire. Si perde la scorciatoia di due tocchi per archiviare, prezzo
 * accettato da Jomar guardando il mockup (2026-12-01).
 */
export default function AccountsPageClient({ accounts, trips, rail = false, currentId = null }: AccountsPageClientProps) {
	const { locale, t } = useI18n();
	const router = useRouter();
	const [creating, setCreating] = useState(false);
	const [rowError, setRowError] = useState<string | null>(null);
	/** Il conto che si sta riattivando: la sua «Riattiva» si spegne finché risponde. */
	const [pendingId, setPendingId] = useState<string | null>(null);

	const archivedTitleId = rail ? "elenco-archived-accounts-title" : "archived-accounts-title";
	const active = activeAccounts(accounts);
	const archived = accounts.filter((a) => a.archived && isOwnAccount(a));

	/*
	 * ⚠️ L'esito si guarda: un fallimento (conto rimosso in un'altra scheda,
	 * sessione scaduta) era indistinguibile da un successo, e la riga restava
	 * archiviata senza un perché.
	 */
	async function reactivate(id: string) {
		setRowError(null);
		setPendingId(id);
		try {
			const result = await setAccountArchived(id, false);
			if ("error" in result && result.error) {
				setRowError(result.error);
				return;
			}
			// #165 — la riga cambia sezione senza dire niente: lo dice l'annuncio.
			announce(t.announce.accountRestored);
			router.refresh();
		} catch (e) {
			logClientError("[conti] riattiva:", e);
			setRowError(t.accounts.errors.saveFailed);
		} finally {
			setPendingId(null);
		}
	}

	return (
		<div className="flex flex-col flex-1">
			{/*
				Un solo comando, un'azione di testo (v2 §8): il pieno della schermata è
				il «+» della barra. Fino alla 30e era una pastiglia, sul computer il
				bottone principale, ripetuto in fondo alla lista (v2 §14).
			*/}
			<PageHeader
				title={t.accounts.title}
				as={rail ? "h2" : "h1"}
				action={
					<TextAction size="body" onClick={() => setCreating(true)} className="gap-1.5 -mr-1 px-1">
						<Plus size={18} strokeWidth={1.75} aria-hidden />
						{t.accounts.newTitle}
					</TextAction>
				}
			/>

			{accounts.length === 0 ? (
				// Non si raggiunge dall'interfaccia (l'onboarding crea il primo conto e
				// l'ultimo non si archivia): resta lo stato vuoto di prima (scheda §5).
				<div className="flex-1 flex items-center justify-center">
					<EmptyState
						title={t.accounts.emptyTitle}
						description={t.accounts.emptyDescription}
						actionLabel={t.accounts.newTitle}
						onAction={() => setCreating(true)}
					/>
				</div>
			) : (
				<>
					{/*
						⚠️ «Saldo · N conti attivi», mai «Saldo totale»: gli archiviati
						restano fuori dalla somma, e la spiegazione dietro l'etichetta lo dice
						con la frase della home.
					*/}
					<GlassCard aria-label={t.accounts.balanceHeading} className="mt-6">
						<ExplainLabel
							label={`${t.accounts.balanceHeading} · ${plural(t.accounts.activeCount, active.length, locale)}`}
							note={balanceNote(accounts, t)}
						/>
						<HeroAmount amount={saldoContiAttivi(accounts)} className="mt-1.5" />
					</GlassCard>

					<StoneGroup className="mt-6">
						{active.map((a) => (
							<AccountRow key={a.id} account={a} current={a.id === currentId} />
						))}
					</StoneGroup>
					{/*
						Il modo di gestire un conto, detto una volta: senza lo swipe, niente
						nella lista diceva che Modifica e Archivia stanno dentro il conto.
					*/}
					<p className="mt-3 px-1 text-note text-muted">{t.accounts.listHint}</p>

					{rowError && (
						<p role="alert" className="mt-3 text-note text-aka-ink">
							{rowError}
						</p>
					)}

					<AccountsTrips trips={trips} titleId={rail ? "elenco-trips-title" : "trips-title"} />

					{archived.length > 0 && (
						<section aria-labelledby={archivedTitleId} className="mt-8">
							<SectionTitle id={archivedTitleId}>{t.accounts.archivedTitle}</SectionTitle>
							{/* 4 sotto il titolo e 12 sopra il gruppo: il titolo ne porta già 12. */}
							<p className="-mt-2 mb-3 text-note text-muted">{t.accounts.archivedHint}</p>
							<StoneGroup>
								{archived.map((a) => (
									<ArchivedAccountRow
										key={a.id}
										account={a}
										current={a.id === currentId}
										pending={pendingId === a.id}
										onReactivate={() => void reactivate(a.id)}
									/>
								))}
							</StoneGroup>
						</section>
					)}
				</>
			)}

			{creating && <AccountSheet account={null} canArchive={active.length > 1} onClose={() => setCreating(false)} />}
		</div>
	);
}

/**
 * L'icona di un conto: quella del tipo, al tratto e senza pastiglia (D13), nel
 * colore del conto (D16). Il colore dice QUALE conto, non un tipo di movimento:
 * è lo stesso del pallino nel chip della home.
 */
function AccountIcon({ account, muted = false }: { account: AccountWithBalance; muted?: boolean }) {
	// Lookup su mappa e non una chiamata: vedi ACCOUNT_ICON_FALLBACK.
	const Icon = (account.type && ACCOUNT_TYPE_ICON[account.type]) || ACCOUNT_ICON_FALLBACK;
	return muted ? (
		<Icon size={22} strokeWidth={1.5} className="text-muted" />
	) : (
		// Il colore di un conto è un dato dell'utente, non un token di classe.
		<Icon size={22} strokeWidth={1.5} style={{ color: accountColor(account.type, account.color) }} />
	);
}

/**
 * Un conto attivo: la riga della lista (v2 §8), con una linea sola. Il tipo non
 * fa da sottotitolo: è decorativo (Fase 20a) e lo dicono già l'icona e quasi
 * sempre il nome. Tutta la riga apre il conto, senza «›» (v2 §14).
 */
function AccountRow({ account, current }: { account: AccountWithBalance; current: boolean }) {
	const { locale, currency } = useI18n();
	return (
		<ListRow
			icon={<AccountIcon account={account} />}
			// Un saldo è neutro anche negativo (v2 §5): l'icona ha il suo colore
			// dallo `style`, l'importo resta nell'inchiostro principale.
			tone="neutral"
			title={account.name}
			amount={formatBalance(account.balance, locale, currency)}
			href={`/conti/${account.id}`}
			current={current}
			journey={{ id: account.id, name: account.name, amount: account.balance }}
		/>
	);
}

/**
 * Un conto archiviato: la stessa riga, con icona e saldo nel testo secondario
 * (non più tutta la riga al 55%, che portava il testo sotto il contrasto AA) e
 * «Riattiva» sotto il saldo.
 *
 * ⚠️ La riga non è un link unico: «Riattiva» è un bottone, e un bottone dentro
 * un link è HTML non valido. Il link è nome e icona; il bottone gli sta accanto.
 */
function ArchivedAccountRow({
	account,
	current,
	pending,
	onReactivate,
}: {
	account: AccountWithBalance;
	current: boolean;
	pending: boolean;
	onReactivate: () => void;
}) {
	const { t, locale, currency } = useI18n();
	return (
		<div className={`flex items-center gap-3.5 px-5 py-1.5 ${current ? "bg-selected" : ""}`}>
			<Link
				href={`/conti/${account.id}`}
				aria-current={current ? "page" : undefined}
				className="flex-1 min-w-0 min-h-11 flex items-center gap-3.5 text-foreground rounded-inner active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
			>
				<span aria-hidden className="shrink-0 flex">
					<AccountIcon account={account} muted />
				</span>
				<span className="truncate text-body font-medium">{account.name}</span>
			</Link>
			<span className="shrink-0 flex flex-col items-end">
				<span className="text-body font-medium tabular-nums whitespace-nowrap text-muted">
					{formatBalance(account.balance, locale, currency)}
				</span>
				{/* Il bersaglio resta 44; il disegno è una riga sotto il saldo. */}
				<TextAction onClick={onReactivate} disabled={pending} className="-my-2.5 -mr-1 px-1">
					{t.accounts.reactivate}
				</TextAction>
			</span>
		</div>
	);
}
