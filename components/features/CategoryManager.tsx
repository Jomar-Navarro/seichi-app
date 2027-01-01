"use client";

import { useState } from "react";
import { Pencil, Trash2, Plus } from "lucide-react";
import { TIPO_COLOR, TIPO_INK } from "@/lib/transaction-utils";
import CategoryIcon from "@/components/UI/CategoryIcon";
import ConfirmDialog from "@/components/UI/ConfirmDialog";
import Button from "@/components/UI/Button";
import CategorySheet from "./CategorySheet";
import { useI18n } from "./I18nProvider";
import { useDeleteWithUndo } from "./useDeleteWithUndo";
import { checkCategoryDeletion } from "@/app/(main)/impostazioni/actions";
import { logClientError } from "@/lib/client-errors";
import { useVisibleRows } from "@/lib/pending-deletion";
import type { Category } from "@/types";

// `as const` per poter indicizzare i dizionari senza cast: sono le stesse cinque
// chiavi di `categories_type_check`.
const TYPES = ["entrata", "spesa", "investimento", "risparmio", "abbonamento"] as const;

export default function CategoryManager({ categories: all }: { categories: Category[] }) {
	const { t } = useI18n();
	const [sheetOpen, setSheetOpen] = useState(false);
	const [editing, setEditing] = useState<Category | null>(null);
	const [presetType, setPresetType] = useState<string | null>(null);
	const categories = useVisibleRows(all);
	const deleteWithUndo = useDeleteWithUndo();
	/** La categoria di cui si chiede al server se è in uso. */
	const [checking, setChecking] = useState<string | null>(null);
	const [refused, setRefused] = useState<{ error: string; blocked?: true } | null>(null);

	function openCreate(type: string) {
		setEditing(null);
		setPresetType(type);
		setSheetOpen(true);
	}

	function openEdit(cat: Category) {
		setEditing(cat);
		setPresetType(null);
		setSheetOpen(true);
	}

	async function handleDelete(id: string) {
		if (checking) return;
		setChecking(id);
		try {
			const { error, blocked } = await checkCategoryDeletion(id);
			if (error) setRefused({ error, blocked });
			else deleteWithUndo("category", id);
		} catch (e) {
			logClientError("[categorie] controllo prima di eliminare:", e);
			setRefused({ error: t.categories.checkFailed });
		} finally {
			setChecking(null);
		}
	}

	return (
		<>
			{/*
				Da `xl:` la pagina sta nel pannello accanto all'elenco di Impostazioni
				(#261), largo ~700 a 1440: le cinque sezioni vanno su due colonne
				invece di allungare la pagina. Le righe restano dentro la loro card,
				con i loro divisori.
			*/}
			<div className="flex flex-col gap-5.5 xl:grid xl:grid-cols-2 xl:gap-x-6 xl:items-start">
				{TYPES.map((type) => {
					const items = categories.filter((c) => c.type === type);
					const color = TIPO_COLOR[type];
					const ink = TIPO_INK[type];

					return (
						<div key={type}>
							{/* Header gruppo */}
							<div className="flex items-center gap-2 mb-2.5 ml-0.5">
								<span
									className="w-2 h-2 rounded-full shrink-0"
									style={{ background: color }}
								/>
								{/* Era `{type}`, cioè il valore grezzo del database stampato a
								    schermo: in inglese avrebbe continuato a dire "entrata". */}
								<span className="text-[11.5px] font-semibold tracking-[1.6px] uppercase text-muted">
									{t.typesSingular[type]}
								</span>
								<span className="ml-auto text-[11.5px] text-muted">{items.length}</span>
							</div>

							{/* Card gruppo */}
							<div className="rounded-[22px] bg-card card-shadow-ring overflow-hidden">
								{items.map((cat) => (
										<div
											key={cat.id}
											data-row-key={cat.id}
											className="flex items-center gap-3 h-15.5 px-4 border-b border-subtle last:border-b-0"
										>
											<span
												className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
												style={{ background: `color-mix(in srgb, ${color} 14%, transparent)`, color }}
											>
												<CategoryIcon name={cat.icon} size={17} />
											</span>
											<span className="flex-1 text-sm font-medium truncate">{cat.name}</span>

											{/*
												issue #69 — 44px verticali (la riga è alta 62px, c'è
												spazio), ma SOLO 28px orizzontali: i due bottoni sono
												adiacenti con appena 12px di gap fra loro, e allargarli
												anche in orizzontale li farebbe sovrapporre. Residuo
												dichiarato — la larghezza piena servirebbe una riga
												ridisegnata, non una correzione di rendering.
											*/}
											<button
												onClick={() => openEdit(cat)}
												className="w-7 h-11 -my-2 rounded-[9px] flex items-center justify-center bg-control active:opacity-70"
												aria-label={t.common.edit}
											>
												<Pencil size={13} className="text-muted" />
											</button>
											<button
												onClick={() => handleDelete(cat.id)}
												aria-busy={checking === cat.id}
												className="w-7 h-11 -my-2 rounded-[9px] flex items-center justify-center active:opacity-70"
												style={{ background: "color-mix(in srgb, var(--color-aka) 8%, transparent)" }}
												aria-label={t.common.delete}
											>
												<Trash2 size={13} style={{ color: "var(--color-aka)" }} />
											</button>
										</div>
								))}

								{/* Nuova <tipo> */}
								<button
									onClick={() => openCreate(type)}
									className="flex items-center gap-2.5 h-13 px-4 w-full text-left active:opacity-70"
								>
									<Plus size={15} strokeWidth={1.8} style={{ color }} />
									{/* L'icona resta sull'accento (per i grafici basta 3:1),
									    l'etichetta no: è testo e vuole l'inchiostro. */}
									{/* ⚠️ Era `nuova {type}` per tutti e cinque i tipi, che in
									    italiano è sbagliato per tre: "nuova investimento",
									    "nuova risparmio", "nuova abbonamento". L'aggettivo si
									    accorda col genere del nome, e il genere non sta nella
									    chiave del database. Ora è una frase intera per tipo. */}
									{/* issue #126 — `capitalize` maiuscolizza OGNI parola
									    ("Nuova Entrata"): `t.newByType` è già una frase
									    intera con la propria maiuscola iniziale. */}
									<span className="text-[13px] font-medium" style={{ color: ink }}>
										{t.newByType[type]}
									</span>
								</button>
							</div>
						</div>
					);
				})}
			</div>

			{/* Montato solo da aperto: è il montaggio a dare al form uno stato
			    pulito, così `CategorySheet` non deve riazzerarsi in un effetto.
			    La `key` copre il passaggio da una categoria all'altra (o da una
			    esistente alla creazione) senza chiudere in mezzo. */}
			{sheetOpen && (
				<CategorySheet
					key={editing?.id ?? `new:${presetType ?? ""}`}
					category={editing}
					presetType={presetType}
					onClose={() => setSheetOpen(false)}
				/>
			)}

			{/* Non si può eliminare, e si dice perché. Da leggere subito: `role="alert"`. */}
			{refused && (
				<ConfirmDialog
					title={refused.blocked ? t.categories.inUseTitle : t.undo.failed.category}
					onClose={() => setRefused(null)}
				>
					<p role="alert" className="text-note text-muted mb-5">
						{refused.error}
					</p>
					<Button variant="secondary" size="compact" onClick={() => setRefused(null)} className="w-full">
						{t.common.close}
					</Button>
				</ConfirmDialog>
			)}
		</>
	);
}
