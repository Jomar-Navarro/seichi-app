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
 * L'albero è quello in cui l'agente ha scritto: i worktree degli agenti
 * (`.claude/worktrees/<nome>/`) che la sua trascrizione nomina in un Edit o in un
 * Write, oppure la radice se non ne ha toccato nessuno. Perché:
 * `CLAUDE_PROJECT_DIR` è la cartella in cui è partita la sessione anche per un
 * agente che lavora in un worktree, e la verifica guardava la radice, la trovava
 * pulita e lasciava chiudere senza aver controllato niente (provato dal vivo il
 * 2026-12-25, con un errore di tipo voluto nel worktree).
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
const project = slash(process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd());
const WORKTREES = `${project}/.claude/worktrees/`;
const MAX_BLOCKS = 3;

function slash(p) {
	return String(p).replace(/\\/g, "/").replace(/\/+$/, "");
}

const run = (cwd, cmd, args) =>
	spawnSync(cmd, args, { cwd, encoding: "utf8", shell: process.platform === "win32", maxBuffer: 20 * 1024 * 1024 });

/** I worktree degli agenti in cui questo agente ha scritto, letti dalla sua trascrizione. */
function touchedWorktrees() {
	const file = input.agent_transcript_path;
	if (!file || !existsSync(file)) return [];
	const roots = new Set();
	const visit = (node) => {
		if (!node || typeof node !== "object") return;
		if (Array.isArray(node)) {
			node.forEach(visit);
			return;
		}
		if (node.type === "tool_use" && /^(Edit|MultiEdit|Write|NotebookEdit)$/.test(node.name)) {
			const target = node.input?.file_path ?? node.input?.notebook_path;
			const abs = typeof target === "string" ? slash(path.resolve(project, target)) : "";
			if (abs.toLowerCase().startsWith(WORKTREES.toLowerCase())) {
				const name = abs.slice(WORKTREES.length).split("/")[0];
				if (name) roots.add(WORKTREES + name);
			}
		}
		Object.values(node).forEach(visit);
	};
	for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
		if (!line.trim()) continue;
		try {
			visit(JSON.parse(line));
		} catch {
			// Una riga scritta a metà: la trascrizione cresce mentre la si legge.
		}
	}
	return [...roots];
}

function changedFiles(root) {
	const git = (args) => (run(root, "git", args).stdout || "").split(/\r?\n/).filter(Boolean);
	return [...new Set([...git(["diff", "--name-only", "HEAD"]), ...git(["ls-files", "--others", "--exclude-standard"])])].filter(
		(f) => /\.(ts|tsx|mts|mjs)$/.test(f) && existsSync(path.join(root, f)),
	);
}

const roots = touchedWorktrees();
const targets = (roots.length > 0 ? roots : [project])
	.map((root) => ({ root, changed: changedFiles(root) }))
	.filter((target) => target.changed.length > 0);
if (targets.length === 0) process.exit(0);

const counterFile = path.join(tmpdir(), `seichi-verifica-stop-${input.agent_id || input.session_id || "x"}.txt`);
const blocks = existsSync(counterFile) ? Number(readFileSync(counterFile, "utf8")) || 0 : 0;
if (blocks >= MAX_BLOCKS) process.exit(0);

/** Le righe d'errore, o l'inizio dell'output se il comando non è nemmeno partito. */
function excerpt(result, pattern, max) {
	const all = (result.stdout + result.stderr).trim().split(/\r?\n/);
	const lines = pattern ? all.filter((l) => pattern.test(l)) : all;
	return (lines.length > 0 ? lines : all).slice(0, max).join("\n");
}

const problems = [];
for (const { root, changed } of targets) {
	const where = root === project ? "" : ` in ${root.slice(project.length + 1)}`;
	const tsc = run(root, "npx", ["tsc", "--noEmit", "--pretty", "false"]);
	if (tsc.status !== 0) problems.push(`tsc rosso${where}:\n${excerpt(tsc, /error TS/, 15)}`);
	const lint = run(root, "npx", ["eslint", "--max-warnings", "0", ...changed]);
	if (lint.status !== 0) problems.push(`eslint rosso sui file cambiati${where}:\n${excerpt(lint, null, 25)}`);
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
