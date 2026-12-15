#!/usr/bin/env node
/**
 * L'esecutore non chiude con i controlli rossi (Fase 29d, #282): un hook `Stop`
 * nel suo frontmatter, che Claude Code trasforma in `SubagentStop`.
 *
 * Se l'albero ha file TypeScript cambiati, esegue `tsc --noEmit` e `eslint` su
 * quei file; se uno dei due è rosso, rimanda indietro l'agente con gli errori.
 * Perché: il resoconto di un agente è un'affermazione, e Anthropic consiglia di
 * chiedere la prova (il comando e il suo esito) invece di «i test passano».
 *
 * Al massimo tre rinvii per agente, poi lascia chiudere: un errore che l'agente
 * non sa togliere (o che non è suo, perché l'albero è condiviso) va nel
 * resoconto, non in un ciclo che consuma token.
 */
import { readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const input = JSON.parse(readFileSync(0, "utf8"));
const project = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const MAX_BLOCKS = 3;

const run = (cmd, args) =>
	spawnSync(cmd, args, { cwd: project, encoding: "utf8", shell: process.platform === "win32", maxBuffer: 20 * 1024 * 1024 });

const git = (args) => (run("git", args).stdout || "").split(/\r?\n/).filter(Boolean);
const changed = [...new Set([...git(["diff", "--name-only", "HEAD"]), ...git(["ls-files", "--others", "--exclude-standard"])])].filter(
	(f) => /\.(ts|tsx|mts|mjs)$/.test(f) && existsSync(path.join(project, f)),
);
if (changed.length === 0) process.exit(0);

const counterFile = path.join(tmpdir(), `seichi-verifica-stop-${input.agent_id || input.session_id || "x"}.txt`);
const blocks = existsSync(counterFile) ? Number(readFileSync(counterFile, "utf8")) || 0 : 0;
if (blocks >= MAX_BLOCKS) process.exit(0);

const problems = [];
const tsc = run("npx", ["tsc", "--noEmit", "--pretty", "false"]);
if (tsc.status !== 0) {
	const lines = (tsc.stdout + tsc.stderr).split(/\r?\n/).filter((l) => /error TS/.test(l));
	problems.push(`tsc rosso (${lines.length} errori):\n${lines.slice(0, 15).join("\n")}`);
}
const lint = run("npx", ["eslint", "--max-warnings", "0", ...changed]);
if (lint.status !== 0) {
	const out = (lint.stdout + lint.stderr).trim().split(/\r?\n/).slice(0, 25).join("\n");
	problems.push(`eslint rosso sui file cambiati:\n${out}`);
}
// Verde: il conto dei rinvii riparte, o tre rossi di agenti diversi con la
// stessa chiave (senza `agent_id`) lascerebbero passare il quarto senza controlli.
if (problems.length === 0) {
	rmSync(counterFile, { force: true });
	process.exit(0);
}

writeFileSync(counterFile, String(blocks + 1));
const last = blocks + 1 === MAX_BLOCKS;
process.stdout.write(
	JSON.stringify({
		decision: "block",
		reason:
			`[verifica-stop ${blocks + 1}/${MAX_BLOCKS}] Prima di chiudere, i controlli devono essere verdi.\n${problems.join("\n\n")}\n` +
			(last
				? "È l'ultimo rinvio: se l'errore non è tuo o non sai toglierlo, scrivilo nel resoconto con il messaggio esatto."
				: "Correggi, oppure, se l'errore è in un file fuori dal tuo perimetro, scrivilo nel resoconto."),
	}),
);
process.exit(0);
