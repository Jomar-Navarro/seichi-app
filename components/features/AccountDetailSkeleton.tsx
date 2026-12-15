"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { ExplainLabel, HeroAmount } from "@/components/UI/HeroFigure";
import PageHeader from "@/components/UI/PageHeader";
import { GlassCard } from "@/components/UI/Surface";
import TextAction from "@/components/UI/TextAction";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "./I18nProvider";

/**
 * Lo scheletro di `/conti/[id]` (29d, #282): la pagina vera con i dati che
 * mancano al posto dei dati. Testata, vetro ed etichetta sono quelli di
 * `AccountDetailClient`, con le stesse classi: l'animazione che porta nome e
 * cifra dalla riga alla testata atterra qui, e poi la pagina vera deve stare
 * nello stesso rettangolo.
 *
 * Il nome e il saldo li conosce la riga toccata (`journeyPreview`), ma solo se
 * è la riga di QUESTO conto: un URL aperto a mano, una ricarica o l'anteprima
 * di un altro conto non devono mostrare il nome o la cifra di un altro.
 */
export default function AccountDetailSkeleton() {
	const { t } = useI18n();
	const { id } = useParams<{ id: string }>();
	// Letta al montaggio e tenuta: l'anteprima scade da sé (useUIStore), e una
	// navigazione lenta non deve perdere il nome a metà caricamento.
	const [preview] = useState(() => useUIStore.getState().journeyPreview);
	const known = preview && preview.id === id ? preview : null;

	return (
		<>
			{/* Le forme sono un disegno; ai lettori di schermo lo stato si dice. */}
			<p role="status" data-skeleton="conto" className="sr-only">
				{t.common.loading}
			</p>
			<PageHeader
				// Senza anteprima il titolo è una riga vuota alta come quella vera: il nome
				// non si inventa, e l'altezza (44) tiene ferma la pagina all'arrivo.
				title={known ? known.name : "\u00a0"}
				// Un titolo vuoto non è una meta: il nome atterra solo dove c'è.
				journeyId={known ? id : undefined}
				backHref="/conti"
				backHiddenOnSplit
				action={
					// «Modifica» c'è per la larghezza: invisibile e fuori dal Tab, non è un
					// comando che si possa toccare prima che la pagina sappia a chi
					// appartiene. `TextAction` non prende `aria-hidden`, quindi lo porta
					// l'involucro; `invisible` tiene il posto e il bottone, disabilitato e
					// nascosto, non si raggiunge.
					<span aria-hidden className="invisible flex">
						<TextAction size="body" onClick={() => {}} disabled className="-mr-1 px-1">
							{t.common.edit}
						</TextAction>
					</span>
				}
			/>

			<GlassCard aria-label={t.accounts.balanceHeading} className="mt-6">
				<ExplainLabel label={t.accounts.balanceHeading} note={t.accounts.balanceNoteOne} />
				{known ? (
					<HeroAmount amount={known.amount} journeyId={id} className="mt-1.5" />
				) : (
					<Placeholder />
				)}
				<p aria-hidden className="mt-2 text-note">
					<span className="inline-block w-44 h-3.5 align-middle rounded-full bg-track" />
				</p>
			</GlassCard>
		</>
	);
}

/**
 * Il posto della cifra senza anteprima: una cifra vera ma invisibile dà la
 * stessa altezza di riga, e sopra ci sta il blocco.
 */
function Placeholder() {
	return (
		<div aria-hidden className="relative mt-1.5">
			<HeroAmount amount={0} className="invisible" />
			<span className="absolute left-0 top-1/2 -translate-y-1/2 w-52 h-10 rounded-inner bg-track" />
		</div>
	);
}
