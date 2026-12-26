import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Calculator } from "lucide-react";
import CommandRow from "@/components/UI/CommandRow";
import { StoneGroup } from "@/components/UI/Surface";
import LoadError from "@/components/UI/LoadError";
import HomeHero from "@/components/features/HomeHero";
import HomeNoted from "@/components/features/HomeNoted";
import HomeSaved from "@/components/features/HomeSaved";
import HomeTrend from "@/components/features/HomeTrend";
import HomeTrips from "@/components/features/HomeTrips";
import HomeGreeting from "@/components/features/HomeGreeting";
import CoachBubble from "@/components/features/CoachBubble";
import AccountSelector from "@/components/features/AccountSelector";
import { getDashboardTotals, getTransactions } from "./action";
import { getAccounts } from "./conti/actions";
import OpenTripsBookmark from "./viaggi/OpenTripsBookmark";
import { getGoals } from "./risparmi/actions";
import RecentTransaction from "@/components/features/RecentTransaction";
import DashboardRefresher from "@/components/features/DashboardRefresher";
import ViewedAccount from "@/components/features/ViewedAccount";
import HomeSkeleton from "@/components/features/HomeSkeleton";
import { WriteOfflineBookmark } from "@/components/features/OfflineBookmark";
import ProfileMenu from "@/components/features/ProfileMenu";
import NotificationBell from "@/components/features/NotificationBell";
import { getUnreadCount } from "@/app/(main)/notification-actions";
import { getFirstStepsVisibility, getProfileHeader } from "@/lib/account";
import { activeAccounts, balanceNote, isOwnAccount } from "@/lib/accounts";
import { requireUser } from "@/lib/auth";
import { loadFirstSteps } from "@/lib/first-steps-server";
import FirstSteps, { FirstStepsSkeleton } from "@/components/features/FirstSteps";
import { getSelectedAccount } from "@/lib/accounts-server";
import { getI18n } from "@/lib/i18n/server";
import { formatDate, plural, shortMonth } from "@/lib/i18n/format";
import { logServerError } from "@/lib/errors";
import { progressoTraguardi, saldoContiAttivi } from "@/lib/totals";

export default async function MainPage({
	searchParams,
}: {
	searchParams: Promise<{ conto?: string }>;
}) {
	/*
	 * ⚠️ Il filtro sta nell'URL e non in uno stato del client: i totali li somma
	 * Postgres dentro un server component, quindi cambiare conto deve rendere di
	 * nuovo dal server. Con uno stato locale il fetch sarebbe dovuto tornare nel
	 * browser, disfacendo il lavoro di `dashboard_totals`.
	 *
	 * ⚠️ Ma l'URL da solo rendeva la scelta EFFIMERA: "Home" nella bottom nav
	 * punta a `/`, quindi ogni giro fuori e ritorno azzerava il filtro. Dalla 20b
	 * c'è anche una memoria in cookie — vedi `getSelectedAccount`, che spiega
	 * anche perché URL e cookie non vanno trattati allo stesso modo quando il
	 * conto non esiste più.
	 *
	 * La forma dell'id si valida là dentro, PRIMA che il valore arrivi alla RPC:
	 * `dashboard_totals(p_account_id uuid)` con `/?conto=abc` solleva `22P02` e il
	 * ramo d'errore sostituirebbe **l'intera dashboard** con "Errore" — niente
	 * card, niente conti, nessuna via d'uscita se non modificare l'URL a mano.
	 */
	const { conto } = await searchParams;
	const { id: accountId, fromUrl } = await getSelectedAccount(conto);

	return (
		<>
			{/*
				⚠️ Il conto guardato (#112) si dichiara QUI, accanto al Suspense e non
				dentro (#217). In fondo a `DashboardContent` si montava solo all'arrivo
				delle sei letture, e per tutto lo scheletro il + — che sta nel layout
				ed è già attivo — apriva un form che non trovava nessuna dichiarazione:
				ripiegava sul primo conto attivo, e la dichiarazione arrivata dopo non
				lo correggeva, perché il form legge il conto una volta sola, apposta.

				Qui il conto NON è ancora validato: il `redirect` per un conto che non
				è dell'utente sta in `DashboardContent`, dopo la lettura dei conti, e
				aspettarlo vorrebbe dire rimettere la dichiarazione dietro lo scheletro.
				Non serve: il form propone il conto guardato solo se è fra i conti che
				ha appena letto, sotto RLS, e non è archiviato. Un id che non è tuo
				ricade sul primo attivo.
			*/}
			<ViewedAccount id={accountId} />
			{/*
				⚠️ La `key` rimonta il contenuto quando cambia il conto selezionato.
				Senza, il Suspense non si riattiva sulla navigazione soft e si vedrebbero
				i totali del conto precedente finché non arrivano i nuovi.
			*/}
			<Suspense key={accountId ?? "all"} fallback={<HomeSkeleton />}>
				<DashboardContent accountId={accountId} fromUrl={fromUrl} />
			</Suspense>
		</>
	);
}

async function DashboardContent({
	accountId,
	fromUrl,
}: {
	accountId: string | null;
	fromUrl: boolean;
}) {
	/*
	 * La card «Primi passi» (#163) parte PRIMA delle letture della pagina e non
	 * viene aspettata qui: la attende `<FirstSteps>` sotto il suo Suspense.
	 * Aspetta solo la lettura del profilo (la stessa di `getProfileHeader`,
	 * `cache()`), e se la card è chiusa si ferma lì: la RPC parte solo a card
	 * aperta, quindi la home resta a sette richieste dopo «Ho capito».
	 * Non rifiuta mai (vedi `loadFirstSteps`): può restare senza nessuno che la
	 * aspetti, se più giù la pagina si ferma su un errore o un redirect.
	 */
	const firstStepsPromise = loadFirstSteps();
	const [result, transaction, goalsResult, profile, unreadResult, accountsResult] =
		await Promise.all([
			getDashboardTotals(accountId),
			/*
			 * ⚠️ Il conto va passato anche QUI, non solo ai totali.
			 * Senza, la home filtrata mostrava le somme di un conto e sotto i
			 * movimenti recenti di TUTTI: il selettore dichiarava "stai guardando
			 * Conto principale" mentre la lista lo smentiva tre centimetri più
			 * giù. Trovato guardando uno screenshot, non da un controllo: i tipi
			 * erano corretti e il parametro semplicemente mancava.
			 */
			getTransactions({ limit: 5, conto: accountId ?? undefined, withAttachmentCounts: true, hideTripTwins: true }),
			getGoals(),
			getProfileHeader(),
			getUnreadCount(),
			getAccounts(),
		]);
	const { t, locale } = await getI18n();
	const { user, currency } = await requireUser();
	// Già risolta: è la lettura del profilo che `getProfileHeader()` ha appena fatto.
	const firstStepsVisibility = await getFirstStepsVisibility();

	// Il conteggio arriva già risolto dal server così il badge non lampeggia da
	// zero al numero vero. Su errore si mostra 0: un badge sbagliato in eccesso
	// manderebbe l'utente ad aprire un pannello che non ha niente di nuovo.
	const unreadCount = "data" in unreadResult ? unreadResult.data : 0;

	/*
	 * ⚠️ Il messaggio del database si LOGGA prima di scomparire.
	 *
	 * Queste due righe rendevano lo stesso "Errore" generico per due loader
	 * diversi, buttando via il messaggio di Postgres: davanti a una home rotta non
	 * si sapeva né QUALE query fosse fallita né PERCHÉ, e l'unico modo di scoprirlo
	 * era rimetterci dentro un log a mano. All'utente resta la frase generica —
	 * un errore SQL grezzo a schermo non lo aiuta e racconta la forma dello schema
	 * — ma al server resta la traccia.
	 */
	if ("error" in result) {
		logServerError("[home] getDashboardTotals:", result.error);
		return <LoadError message={t.common.pageLoadFailed} className="min-h-dvh justify-center" />;
	}
	if ("error" in transaction) {
		logServerError("[home] getTransactions:", transaction.error);
		return <LoadError message={t.common.pageLoadFailed} className="min-h-dvh justify-center" />;
	}

	// ⚠️ I conti degradano, non bloccano: un errore qui non deve far sparire la
	// home. Il selettore semplicemente non compare, e la pagina resta quella di
	// prima della fase — a differenza dei totali, senza cui non c'è niente da
	// mostrare. Stesso trattamento già riservato agli obiettivi qui sotto.
	const accounts = "error" in accountsResult ? [] : accountsResult.data;
	if ("error" in accountsResult) {
		logServerError("[home] getAccounts:", accountsResult.error);
	}

	/*
	 * ⚠️ Un conto ben formato ma non tuo (o cancellato altrove) NON deve produrre
	 * una pagina che mente.
	 *
	 * La RLS fa già la sua parte — i totali tornerebbero vuoti — ma il chip
	 * direbbe "Tutti i conti" sopra dei dati filtrati su un id fantasma: la
	 * stessa contraddizione etichetta/dati corretta poco sopra per i movimenti
	 * recenti.
	 *
	 * ⚠️ **Le due provenienze si correggono in modo DIVERSO**, e il primo tentativo
	 * aveva chiuso solo metà del problema.
	 *
	 * Dall'URL si torna su `/`: è un'istruzione sbagliata, si annulla. Vale anche per il
	 * conto di un viaggio (#305), che non è un conto da guardare: si legge dal viaggio.
	 *
	 * Dal cookie NON si può fare lo stesso — `/` rileggerebbe lo stesso cookie e
	 * rimanderebbe su `/`, all'infinito. Ma nemmeno si può *lasciar correre*, ed
	 * è il difetto trovato in review: senza redirect la pagina resta **filtrata
	 * su un id fantasma** (totali a zero) mentre il chip, non trovandolo fra i
	 * conti, scrive "Tutti i conti". Etichetta e dati che si contraddicono — cioè
	 * proprio ciò che questo blocco esiste per impedire, riaperto dalla memoria.
	 *
	 * La via d'uscita è `?conto=` vuoto: un parametro PRESENTE ma vuoto è
	 * un'istruzione ("nessun conto") e batte il cookie, quindi la destinazione non
	 * può rimbalzare indietro. Un salto solo, e solo in un caso che oggi non è
	 * raggiungibile dall'interfaccia — i conti non si cancellano, si archiviano, e
	 * gli archiviati restano nella vista.
	 */
	if (accountId && accounts.length > 0 && !accounts.some((a) => a.id === accountId && isOwnAccount(a))) {
		redirect(fromUrl ? "/" : "/?conto=");
	}

	const goals = "error" in goalsResult ? [] : goalsResult.data;
	/*
	 * ⚠️ La percentuale si mostra SOLO senza filtro conto.
	 *
	 * `risparmiMese` è filtrato per conto, `getGoals()` no: gli obiettivi non
	 * appartengono a un conto — un traguardo si finanzia da dove si vuole. Con
	 * un conto selezionato la card accostava un importo "da questo conto, questo
	 * mese" a una percentuale "su tutto, da sempre": due scope in una card, che è
	 * proprio l'accostamento *luogo/traguardo* respinto progettando la fase.
	 */
	const goalsProgress = accountId === null ? progressoTraguardi(goals) : null;

	/*
	 * Il saldo e le sue parole. Con un conto scelto è il saldo di QUEL conto: il
	 * flusso sotto è filtrato, e una giacenza globale accanto sarebbe due ambiti
	 * nella stessa card. Il conto scelto si cerca fra TUTTI, archiviati
	 * compresi: se è appena stato archiviato mentre lo si guardava, la card
	 * continua a parlare di lui. «Saldo», mai «Saldo totale» (glossario).
	 *
	 * Senza conti letti (`getAccounts()` fallita) il saldo non si mostra: vedi
	 * `HomeHero`.
	 */
	const active = activeAccounts(accounts);
	// I viaggi aperti sono i loro conti collegati (stesso nome, saldo = la mia posizione):
	// nessuna lettura in più.
	const openTrips = accounts.flatMap((a) =>
		a.trip_id && !a.archived ? [{ id: a.trip_id, name: a.name, balance: a.balance }] : [],
	);
	const selected = accounts.find((a) => a.id === accountId) ?? null;
	const balance =
		accounts.length === 0
			? null
			: selected
				? {
						amount: selected.balance,
						label: `${t.accounts.balanceHeading} · ${selected.name}`,
						note: t.home.balanceNoteOne,
					}
				: {
						amount: saldoContiAttivi(accounts),
						label: `${t.accounts.balanceHeading} · ${plural(t.accounts.activeCount, active.length, locale)}`,
						note: balanceNote(accounts, t),
					};

	/*
	 * ⚠️ Mesi ed etichette si calcolano QUI, nel server component, non nei pezzi
	 * client. I confini dei bucket li calcola `getDashboardTotals` col `new
	 * Date()` del server, quindi i nomi devono nascere dallo stesso orologio dei
	 * numeri che descrivono: calcolati nel browser, nelle prime ore del mese
	 * scriverebbero «dicembre» sopra i totali di novembre.
	 */
	const now = new Date();
	const monthLabel = formatDate(now, locale, { month: "long" });
	const trendMonths = result.flussoTrend.map((_, i, all) => {
		const month = new Date(now.getFullYear(), now.getMonth() - (all.length - 1) + i, 1);
		return { short: shortMonth(month, locale), long: formatDate(month, locale, { month: "long" }) };
	});

	return (
		/*
			Il fondo è fermo (D8): gli aloni che respiravano dietro la home sono
			usciti con la 30b, restano solo dove l'app si presenta.

			Margini della v2 (§7): 20 sul telefono, 40 dal computer; in basso, sul
			telefono, lo spazio della barra che galleggia (68 più 24 dal bordo).
			Da `lg:` il contenitore delle pagine (`stili.md`): a 1440 di finestra il
			contenuto è ~1100, e cresce fino a 1360 (#261, D22).
		*/
		<div className="flex flex-col px-5 pt-7 pb-35 lg:px-10 lg:pt-9 lg:pb-12 lg:max-w-360 lg:mx-auto lg:w-full">
			{/*
				L'intestazione. Sul telefono: a sinistra l'avatar col saluto e il nome
				(il gruppo intero apre il menu del profilo), a destra coach e
				notifiche, sotto il chip del conto. Dal computer una riga sola:
				saluto e nome senza avatar (il profilo sta nella barra laterale), il
				chip, le pastiglie a destra.

				⚠️ Il selettore è montato DUE volte, una per breakpoint, e ne è
				visibile sempre uno solo (#111): con un'istanza sola spostata dal CSS,
				l'ordine del DOM poteva seguire una sola delle due righe, e sul
				telefono tastiera e screen reader avrebbero letto il chip PRIMA di
				coach e campanella. Lo stato del filtro non si sdoppia, perché vive
				nell'URL e nel cookie; la copia nascosta è `display: none`, fuori dal
				Tab e dall'albero di accessibilità.

				⚠️ `justify-self-start` sul profilo: in una cella di griglia si
				allargherebbe a tutta la colonna, e il menu, che si chiude ai tocchi
				FUORI dal suo contenitore, non si chiuderebbe più toccando il vuoto
				fino alle pastiglie. `shrink-0` sulle pastiglie: con due il contenuto
				supera i 320 px, ed è il nome a dover cedere (`truncate`).
			*/}
			<div className="grid grid-cols-[1fr_auto] items-center gap-y-4 gap-x-3 lg:flex lg:gap-5">
				<div className="justify-self-start min-w-0 lg:hidden">
					<ProfileMenu
						initials={profile.initials}
						avatarUrl={profile.avatarUrl}
						name={profile.displayName}
						greeting={<HomeGreeting />}
					/>
				</div>
				{/* Il saluto del computer: non è un comando, quindi niente bottone. */}
				<div className="hidden lg:flex flex-col gap-0.5 min-w-0">
					<p className="text-note text-muted">
						<HomeGreeting />
					</p>
					<h1 className="text-title truncate">{profile.displayName}</h1>
				</div>
				{accounts.length > 0 && (
					<div className="hidden lg:block">
						<AccountSelector accounts={accounts} selectedId={accountId} />
					</div>
				)}
				<div className="flex items-center gap-2 shrink-0 row-start-1 col-start-2 lg:ml-auto">
					<CoachBubble accountFiltered={!!accountId} />
					<NotificationBell initialUnread={unreadCount} />
				</div>
				{/* L'istanza del TELEFONO: dopo le pastiglie nel DOM, sotto di loro a schermo. */}
				{accounts.length > 0 && (
					<div className="row-start-2 col-span-2 -my-1 lg:hidden">
						<AccountSelector accounts={accounts} selectedId={accountId} />
					</div>
				)}
			</div>

			{/* Le spese annotate senza rete (#351). Se i conti non si sono letti non si sa in quale viaggio andrebbero, e si tace. */}
			{user && !("error" in accountsResult) && (
				<HomeNoted
					account={user.id}
					trips={openTrips.map((trip) => trip.id)}
					saved={transaction.data.flatMap((tx) => [tx.id, ...(tx.trip_expense_id ? [tx.trip_expense_id] : [])])}
				/>
			)}

			{/*
				«Primi passi» (#163): sopra il vetro, perché per un utente nuovo è la
				cosa da fare prima di avere numeri da guardare. Il Suspense si apre
				solo a card aperta: chiusa non c'è nemmeno lo scheletro. Non dipende
				dal conto guardato: le voci contano su tutti i conti.
			*/}
			{firstStepsVisibility === "open" && (
				<div className="mt-6 lg:mt-7">
					<Suspense fallback={<FirstStepsSkeleton />}>
						<FirstSteps promise={firstStepsPromise} />
					</Suspense>
				</div>
			)}

			<div className="mt-6 lg:mt-7">
				<HomeHero
					balance={balance}
					flow={result.flussoMese}
					parts={{
						income: result.entrateMese,
						expenses: result.speseMese,
						subscriptions: result.abbonaMese,
					}}
					monthLabel={monthLabel}
					accountId={accountId}
				/>
			</div>

			{openTrips.length > 0 && (
				<div className="mt-3">
					<HomeTrips trips={openTrips} />
				</div>
			)}

			{/*
				Sotto il vetro, sul telefono in quest'ordine: Messi da parte, Analisi,
				Movimenti recenti. Dal computer largo (`xl:`, `stili.md`) due colonne
				come nel canvas: la lista a sinistra (tre quinti), Messi da parte e
				Analisi a destra, allineate in alto. A `lg:` la colonna utile è
				~690 px, e la lista in tre quinti avrebbe titoli troncati.

				⚠️ L'ordine del DOM resta quello del telefono: le celle del computer
				si assegnano a mano (`col-start`, `row-start`).

				⚠️ Il conto selezionato viaggia nel link di Analisi: senza, si
				passerebbe da un flusso filtrato a uno su tutti i conti con la stessa
				parola, due numeri a un tocco di distanza (Fase 20a).
			*/}
			<div className="mt-8 flex flex-col gap-8 xl:grid xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:gap-x-5 xl:items-start">
				<div className="flex flex-col gap-3 xl:col-start-2 xl:row-start-1">
					<HomeSaved
						savings={result.risparmiMese}
						investments={result.investimentiMese}
						goalsProgress={goalsProgress}
						accountId={accountId}
					/>
					<HomeTrend
						values={result.flussoTrend}
						months={trendMonths}
						href={accountId ? `/analisi?conto=${accountId}` : "/analisi"}
					/>
					{/* Sul telefono Pianifica non è nella barra: si entra da qui (#146). */}
					<div className="lg:hidden">
						<StoneGroup>
							<CommandRow
								icon={<Calculator size={22} strokeWidth={1.5} />}
								label={t.plan.title}
								subtitle={t.plan.homeSubtitle}
								trailing="page"
								href="/pianifica"
							/>
						</StoneGroup>
					</div>
				</div>

				<RecentTransaction
					transactions={transaction.data}
					attachmentCounts={"attachmentCounts" in transaction ? transaction.attachmentCounts : undefined}
					accounts={accounts}
					viewedAccountId={accountId}
					className="xl:col-start-1 xl:row-start-1"
				/>
			</div>
			<DashboardRefresher />
			{/* Annotare senza rete (#309, #351). Se i conti non si sono letti non si sa dei viaggi, e il segnalibro resta com'è. */}
			{openTrips.length > 0 ? (
				<OpenTripsBookmark />
			) : (
				user && !("error" in accountsResult) && <WriteOfflineBookmark account={user.id} home={currency} trips={[]} />
			)}
		</div>
	);
}
