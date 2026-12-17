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
 * Lo scheletro di `/risparmi/[id]` (29d, #282): gemello di
 * `AccountDetailSkeleton`, sulla pagina di `GoalDetailClient`. Testata (con
 * `wrap`) e vetro hanno le stesse classi; barra e didascalia, che dipendono dai
 * dati, sono segnaposto.
 *
 * L'anteprima si usa solo se è quella di QUESTO obiettivo (`id` dell'URL): mai
 * il nome o la cifra di un altro.
 */
export default function GoalDetailSkeleton() {
	const { t } = useI18n();
	const { id } = useParams<{ id: string }>();
	// Letta al montaggio e tenuta: l'anteprima scade da sé (useUIStore), e una
	// navigazione lenta non deve perdere il nome a metà caricamento.
	const [preview] = useState(() => useUIStore.getState().journeyPreview);
	const known = preview && preview.id === id ? preview : null;

	return (
		<>
			{/* Le forme sono un disegno; ai lettori di schermo lo stato si dice. */}
			<p role="status" data-skeleton="obiettivo" className="sr-only">
				{t.common.loading}
			</p>
			<PageHeader
				// Senza anteprima il titolo è una riga vuota alta come quella vera.
				title={known ? known.name : "\u00a0"}
				// Un titolo vuoto non è una meta: il nome atterra solo dove c'è.
				journeyId={known ? id : undefined}
				wrap
				backHref="/risparmi"
				backHiddenOnSplit
				action={
					// «Modifica» c'è per la larghezza: con `wrap` il titolo di un obiettivo
					// va a capo dove lo lascia il comando, e senza andrebbe a capo in un
					// altro punto. Invisibile e fuori dal Tab (`TextAction` non prende
					// `aria-hidden`, quindi lo porta l'involucro).
					<span aria-hidden className="invisible flex">
						<TextAction size="body" onClick={() => {}} disabled className="ml-2 -mr-1 px-1">
							{t.common.edit}
						</TextAction>
					</span>
				}
			/>

			<GlassCard aria-label={t.goals.saved} className="mt-6">
				{/* Come la pagina: accanto alla cifra il posto del sigillo (29f, #284),
				    vuoto, perché la cifra abbia la stessa colonna. Lo scheletro, come per
				    la barra qui sotto, suppone un traguardo. */}
				<div className="flex items-start gap-3">
					<div className="flex-1 min-w-0">
						<ExplainLabel label={t.goals.saved} note={t.goals.savedNote} />
						{known ? (
							<HeroAmount amount={known.amount} journeyId={id} className="mt-1.5" />
						) : (
							<div aria-hidden className="relative mt-1.5">
								{/* Una cifra vera ma invisibile dà la stessa altezza di riga. */}
								<HeroAmount amount={0} className="invisible" />
								<span className="absolute left-0 top-1/2 -translate-y-1/2 w-52 h-10 rounded-inner bg-track" />
							</div>
						)}
					</div>
					<div aria-hidden className="w-14 h-14 shrink-0" />
				</div>
				<div aria-hidden className="mt-4 h-1 rounded-full bg-track" />
				<p aria-hidden className="mt-2 text-note">
					<span className="inline-block w-44 h-3.5 align-middle rounded-full bg-track" />
				</p>
			</GlassCard>
		</>
	);
}
