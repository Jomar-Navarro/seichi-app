"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { useI18n } from "@/components/features/I18nProvider";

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
	/** Il comando di destra, uno solo. */
	action?: ReactNode;
	className?: string;
}

export default function PageHeader({ title, backHref, backPhoneOnly = false, action, className = "" }: PageHeaderProps) {
	const { t } = useI18n();

	return (
		<div className={`flex items-center gap-1 ${className}`}>
			{backHref && (
				<Link
					href={backHref}
					aria-label={t.common.back}
					className={`w-11 h-11 -ml-3 shrink-0 flex items-center justify-center rounded-full text-foreground active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground ${backPhoneOnly ? "lg:hidden" : ""}`}
				>
					<ChevronLeft size={24} strokeWidth={1.75} aria-hidden />
				</Link>
			)}
			<h1 className="text-title flex-1 min-w-0 truncate">{title}</h1>
			{action}
		</div>
	);
}
