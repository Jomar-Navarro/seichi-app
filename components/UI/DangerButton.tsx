"use client";

import type { ButtonHTMLAttributes } from "react";
import { useArmed } from "./useArmed";

/** Il bottone rosso di una conferma, quello di `Button variant="danger"`: appena comparso non prende tocchi (`useArmed`). */
export default function DangerButton({ className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
	const armed = useArmed();
	return <button {...rest} className={armed ? className : `pointer-events-none ${className}`} />;
}
