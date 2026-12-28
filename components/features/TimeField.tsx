"use client";

import { useState } from "react";
import Field from "@/components/UI/Field";
import { finishTime, typeTime } from "@/lib/clock-input";
import { useI18n } from "./I18nProvider";

/** Un'ora scritta a mano, a 24 ore (`lib/clock-input.ts`): di un volo (#340), o di un posto da vedere (#378). */
export default function TimeField({
	label,
	name,
	hint,
	value,
	onChange,
}: {
	label?: string;
	/** Il nome per chi ascolta, se a schermo due campi dicono la stessa cosa: quelli di un volo sono tutti e due «alle». */
	name?: string;
	hint: string;
	value: string;
	onChange: (text: string) => void;
}) {
	const { t } = useI18n();
	/** L'errore aspetta che si esca dal campo: a metà, «10:5» non è uno sbaglio. */
	const [left, setLeft] = useState(false);
	return (
		<Field
			label={label ?? t.trips.flights.time}
			aria-label={name}
			placeholder={hint}
			inputMode="numeric"
			autoComplete="off"
			value={value}
			onChange={(e) => {
				setLeft(false);
				onChange(typeTime(e.target.value));
			}}
			onBlur={() => {
				setLeft(true);
				onChange(finishTime(value) ?? value);
			}}
			error={left && value !== "" && finishTime(value) === null ? t.trips.flights.timeInvalid : undefined}
		/>
	);
}
