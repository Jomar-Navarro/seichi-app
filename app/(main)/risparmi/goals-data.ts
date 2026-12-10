import { cache } from "react";
import { getGoals } from "./actions";

/**
 * Gli obiettivi, letti una volta per render: li vogliono il layout (la lista
 * accanto) e le due pagine. Anche quella di UN obiettivo legge tutti: il suo
 * «Risparmiato» è lo stesso numero della riga, dalla stessa funzione, e una
 * lettura a parte sarebbe una seconda somma da tenere allineata.
 */
export const loadGoals = cache(getGoals);
