"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { useI18n } from "@/components/features/I18nProvider";
import { returnFromClick, targetMark } from "./journey-motion";

/**
 * L'intestazione di pagina della v2 (§8): il titolo di pagina (28 a 600) a
 * sinistra, al massimo un comando a destra.
 *
 * La freccia indietro c'è solo nelle pagine di secondo livello, quindi solo se
 * arriva `backHref`. Come nel canvas di Impostazioni è una freccia nuda, senza
 * pastiglia: il bersaglio è 44×44 e sporge di 12 a sinistra, così la freccia
 * disegnata si allinea al margine della pagina come il titolo delle pagine
 * senza freccia.
 *
 * Client component per leggere da sé il nome della freccia: così si usa da una
 * pagina server come da un pannello client, senza passare il dizionario.
 */

interface PageHeaderProps {
	title: string;
	/** Dove porta la freccia indietro; senza, la freccia non c'è. */
	backHref?: string;
	/**
	 * La freccia solo sul telefono: Impostazioni è di secondo livello lì (si
	 * apre dal menu del profilo) e di primo sul computer, dove sta nella barra
	 * laterale (30f). `display: none` da `lg:`, quindi fuori dal Tab.
	 */
	backPhoneOnly?: boolean;
	/**
	 * La freccia sparisce da 1280, dove la pagina sta accanto alla lista da cui
	 * si è scelta (#261, Conti): la lista è già lì, e la freccia porterebbe a
	 * una pagina che a quella larghezza mostra la stessa cosa.
	 */
	backHiddenOnSplit?: boolean;
	/**
	 * Il livello del titolo. `h2` per la lista accanto alla pagina, che ha già
	 * il suo `h1`.
	 */
	as?: "h1" | "h2";
	/** Il comando di destra, uno solo. */
	action?: ReactNode;
	/**
	 * Il titolo va a capo invece di troncarsi (30h): il nome di un obiettivo fra
	 * la freccia e «Modifica» non ci sta, ed è il nome di ciò che si è aperto.
	 * La freccia e il comando restano sulla prima linea.
	 */
	wrap?: boolean;
	/**
	 * L'id del conto o dell'obiettivo di cui è il titolo (29d, #282): il nome
	 * della sua riga ci atterra (`useJourneyTarget`). Anche nello scheletro.
	 */
	journeyId?: string;
	className?: string;
}

export default function PageHeader({
	title,
	backHref,
	backPhoneOnly = false,
	backHiddenOnSplit = false,
	as: Heading = "h1",
	action,
	wrap = false,
	journeyId,
	className = "",
}: PageHeaderProps) {
	const { t } = useI18n();
	const backHidden = backPhoneOnly ? "lg:hidden" : backHiddenOnSplit ? "xl:hidden" : "";

	return (
		// Alta 44 anche senza freccia né comando: lo scheletro e lo stato vuoto non
		// hanno il comando, e il titolo saltava di 5 pixel all'arrivo dei dati.
		<div className={`flex min-h-11 ${wrap ? "items-start" : "items-center"} gap-1 ${className}`}>
			{backHref && (
				<Link
					href={backHref}
					// Il nome e la cifra rifanno la strada fino alla loro riga (29d).
					onClick={journeyId ? (event) => returnFromClick(event, journeyId) : undefined}
					aria-label={t.common.back}
					className={`w-11 h-11 -ml-3 shrink-0 flex items-center justify-center rounded-full text-foreground press-small active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground ${backHidden}`}
				>
					<ChevronLeft size={24} strokeWidth={1.75} aria-hidden />
				</Link>
			)}
			{/* 5 sopra e sotto: una linea da 34 sta al centro dei 44 della freccia. */}
			<Heading {...targetMark("name", journeyId)} className={`text-title flex-1 min-w-0 ${wrap ? "py-1.25 wrap-break-word" : "truncate"}`}>{title}</Heading>
			{action}
		</div>
	);
}
