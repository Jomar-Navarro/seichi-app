"use client";

import { useI18n } from "@/components/features/I18nProvider";
import { useClientHour } from "./useClientNow";

/**
 * Il saluto sopra il nome, per ora del giorno (#172, Fase 30b): neutro, dove
 * «Bentornato» aveva un genere. Buongiorno fino alle 12, buon pomeriggio fino
 * alle 18, buonasera la sera e la notte.
 *
 * L'ora è quella del browser (`useClientHour`). Sul server la riga resta vuota
 * ma alta quanto il testo, così il nome sotto non si sposta quando arriva.
 */
export default function HomeGreeting() {
	const { t } = useI18n();
	const hour = useClientHour();

	if (hour === null) return <>{" "}</>;
	const greeting = t.home.greeting;
	if (hour >= 5 && hour < 12) return <>{greeting.morning}</>;
	if (hour >= 12 && hour < 18) return <>{greeting.afternoon}</>;
	return <>{greeting.evening}</>;
}
