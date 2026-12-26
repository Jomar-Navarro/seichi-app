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
 * Gli alberi sono quelli in cui l'agente ha scritto davvero, letti dalla sua
 * trascrizione: ogni worktree degli agenti (`.claude/worktrees/<nome>/`) e la
 * radice, se ha scritto anche lì. Perché: `CLAUDE_PROJECT_DIR` è la cartella in
 * cui è partita la sessione anche per un agente che lavora in un worktree, e la
 * verifica guardava la radice, la trovava pulita e lasciava chiudere senza aver
 * controllato niente (provato dal vivo il 2026-12-25). E un albero solo non
 * basta: chi scrive in un worktree e anche nella radice lasciava la radice senza
 * controlli (la revisione della #357).
 *
 * ⚠️ Chiusa in caso di guasto, come la guardia: una trascrizione che non si legge
 * o un errore del hook rimandano indietro l'agente, non lo lasciano chiudere
 * senza dirlo. Un hook che si rompe esce con 1, e 1 non blocca.
 *
 * Al massimo tre rinvii per agente, poi lascia chiudere: un errore che l'agente
 * non sa togliere (o che non è suo, perché l'albero è condiviso) va nel
 * resoconto, non in un ciclo che consuma token.
 */
import { readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const MAX_BLOCKS = 3;
const WRITE_TOOLS = /^(Edit|MultiEdit|Write|NotebookEdit)$/;

export function slash(p) {
	return String(p).replace(/\\/g, "/").replace(/\/+$/, "");
}

/**
 * Gli alberi in cui l'agente ha scritto: i worktree degli agenti e la radice.
 *
 * Contano solo le scritture riuscite: un Edit o un Write fermato dalla guardia
 * (o fallito) ha un `tool_result` con `is_error`, e non deve far controllare un
 * albero dove non è cambiato niente, magari quello di un altro agente. Si
 * guardano solo i blocchi di primo livello dei messaggi: un `tool_use` scritto
 * dentro un risultato (un Read di un'altra trascrizione) non è una scrittura.
 */
export function writtenRoots(lines, project) {
	const worktrees = `${project}/.claude/worktrees/`;
	const writes = new Map();
	const refused = new Set();
	for (const line of lines) {
		if (!line.trim()) continue;
		let entry;
		try {
			entry = JSON.parse(line);
		} catch {
			continue; // una riga scritta a metà: la trascrizione cresce mentre la si legge
		}
		const content = entry?.message?.content;
		if (!Array.isArray(content)) continue;
		for (const block of content) {
			if (block?.type === "tool_use" && WRITE_TOOLS.test(block.name)) {
				const target = block.input?.file_path ?? block.input?.notebook_path;
				if (typeof target === "string") writes.set(block.id, slash(path.resolve(project, target)));
			} else if (block?.type === "tool_result" && block.is_error) {
				refused.add(block.tool_use_id);
			}
		}
	}
	const roots = new Set();
	const lowerProject = project.toLowerCase();
	for (const [id, abs] of writes) {
		if (refused.has(id)) continue;
		const lower = abs.toLowerCase();
		if (lower.startsWith(worktrees.toLowerCase())) {
			const name = abs.slice(worktrees.length).split("/")[0];
			if (name) roots.add(worktrees + name);
		} else if (lower === lowerProject || lower.startsWith(`${lowerProject}/`)) {
			roots.add(project);
		}
	}
	return [...roots];
}

/** Le righe d'errore, o l'inizio dell'output; e il motivo, se il comando non è nemmeno partito. */
export function excerpt(result, pattern, max) {
	const all = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim().split(/\r?\n/).filter(Boolean);
	const lines = pattern ? all.filter((l) => pattern.test(l)) : all;
	const text = (lines.length > 0 ? lines : all).slice(0, max).join("\n");
	return result.error ? `il comando non è partito (${result.error.message})${text ? `\n${text}` : ""}` : text;
}

function main() {
	let counterFile = path.join(tmpdir(), "seichi-verifica-stop-x.txt");
	const readBlocks = () => (existsSync(counterFile) ? Number(readFileSync(counterFile, "utf8")) || 0 : 0);
	const sendBack = (reason, max = MAX_BLOCKS) => {
		const blocks = readBlocks();
		if (blocks >= max) process.exit(0);
		writeFileSync(counterFile, String(blocks + 1));
		const last = blocks + 1 === max;
		process.stdout.write(
			JSON.stringify({
				decision: "block",
				reason:
					`[verifica-stop ${blocks + 1}/${max}] ${reason}\n` +
					(last
						? "È l'ultimo rinvio: se l'errore non è tuo o non sai toglierlo, scrivilo nel resoconto con il messaggio esatto."
						: "Correggi, oppure, se l'errore è in un file fuori dal tuo perimetro, scrivilo nel resoconto."),
			}),
		);
		process.exit(0);
	};
	process.on("uncaughtException", (error) =>
		sendBack(`la verifica si è rotta (${error?.message ?? error}): non ha controllato niente. Lancia tu tsc ed eslint dove hai scritto, e riporta l'esito nel resoconto.`),
	);

	const input = JSON.parse(readFileSync(0, "utf8"));
	counterFile = path.join(tmpdir(), `seichi-verifica-stop-${input.agent_id || input.session_id || "x"}.txt`);
	const project = slash(process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd());
	const run = (cwd, cmd, args) =>
		spawnSync(cmd, args, { cwd, encoding: "utf8", shell: process.platform === "win32", maxBuffer: 20 * 1024 * 1024 });

	const transcript = input.agent_transcript_path;
	if (!transcript || !existsSync(transcript)) {
		// Un rinvio solo: la domanda è una, e la risposta va nel resoconto.
		sendBack(
			"non trovo la tua trascrizione (`agent_transcript_path`), quindi non so in quale albero hai scritto. Scrivi nel resoconto dove hai lanciato tsc ed eslint, e con che esito.",
			1,
		);
	}

	const changedFiles = (root) => {
		const git = (args) => (run(root, "git", args).stdout || "").split(/\r?\n/).filter(Boolean);
		return [...new Set([...git(["diff", "--name-only", "HEAD"]), ...git(["ls-files", "--others", "--exclude-standard"])])].filter(
			(f) => /\.(ts|tsx|mts|mjs)$/.test(f) && existsSync(path.join(root, f)),
		);
	};

	const targets = writtenRoots(readFileSync(transcript, "utf8").split(/\r?\n/), project)
		.map((root) => ({ root, changed: changedFiles(root) }))
		.filter((target) => target.changed.length > 0);
	if (targets.length === 0) process.exit(0);
	if (readBlocks() >= MAX_BLOCKS) process.exit(0);

	const problems = [];
	for (const { root, changed } of targets) {
		const where = root === project ? " nella radice" : ` in ${root.slice(project.length + 1)}`;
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
	sendBack(`Prima di chiudere, i controlli devono essere verdi.\n${problems.join("\n\n")}`);
}

// Gira sempre, tranne quando la prova dei hook importa le funzioni. Non si
// confronta il percorso dello script: un confronto che sbaglia lascerebbe il hook
// muto, cioè aperto.
if (!process.env.SEICHI_HOOK_PROVA) main();
