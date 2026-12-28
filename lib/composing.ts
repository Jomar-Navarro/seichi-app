import type { KeyboardEvent } from "react";

/**
 * Il tasto serve a chi scrive in giapponese o in cinese, e non a noi: conferma o annulla i caratteri
 * che si stanno componendo. 229: Safari manda quell'Invio quando la composizione è già finita.
 */
export const isComposing = (event: KeyboardEvent) => event.nativeEvent.isComposing || event.keyCode === 229;
