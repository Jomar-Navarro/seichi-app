/**
 * Le scorciatoie da tastiera del computer (#172): quale tasto fa cosa, e quando un tasto è testo.
 * Le esegue `useShortcuts()`, nella barra laterale.
 */
export type Shortcut = "new" | "search";

/** Il tasto, com'è scritto accanto alla voce e in `aria-keyshortcuts`. */
export const SHORTCUT_KEYS: Record<Shortcut, string> = { new: "N", search: "/" };

/** Ciò che serve di un tasto premuto, così si prova senza un browser. */
export type KeyPress = Pick<
	KeyboardEvent,
	"key" | "ctrlKey" | "metaKey" | "altKey" | "repeat" | "isComposing" | "defaultPrevented"
>;

/**
 * La scorciatoia di un tasto, o `null`.
 *
 * ⚠️ Maiuscole e Maiusc non contano: sulla tastiera italiana «/» si fa con Maiusc+7. Con Ctrl, Cmd
 * o Alt il tasto è del browser (Ctrl+N apre una finestra), e tenuto premuto vale una volta sola.
 *
 * ⚠️ Un `keydown` può arrivare senza tasto: Chrome ne manda uno quando compila da solo un campo.
 */
export function shortcutOf(press: KeyPress): Shortcut | null {
	if (typeof press.key !== "string") return null;
	if (press.defaultPrevented || press.repeat || press.isComposing) return null;
	if (press.ctrlKey || press.metaKey || press.altKey) return null;
	const key = press.key.toUpperCase();
	return (Object.keys(SHORTCUT_KEYS) as Shortcut[]).find((s) => SHORTCUT_KEYS[s] === key) ?? null;
}
