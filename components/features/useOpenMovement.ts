"use client";

import { useRouter } from "next/navigation";
import { tripExpenseHref } from "@/lib/trips";
import { useUIStore } from "@/store/useUIStore";
import type { Transaction } from "@/types";

/**
 * Il tocco su un movimento, in ogni lista: apre il suo pannello, o la spesa di viaggio da
 * cui è nato (#305). Un movimento di viaggio è metà di una spesa, e da solo non si cambia.
 */
export function useOpenMovement() {
	const router = useRouter();
	const openEditModal = useUIStore((s) => s.openEditModal);
	return (tx: Transaction) => {
		if (tx.trip_expense_id) router.push(tripExpenseHref(tx.trip_expense_id));
		else openEditModal(tx);
	};
}
