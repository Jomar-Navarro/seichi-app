#!/usr/bin/env node
/**
 * La guardia degli agenti (Fase 29d, #282): un hook `PreToolUse` che rende vere
 * due promesse che prima stavano solo nella consegna.
 *
 * - `perimetro` (esecutore, su Edit e Write): si scrive solo nei file elencati in
 *   `.claude/perimetro.txt`, che l'orchestratore riscrive a ogni consegna. Senza
 *   l'elenco non si scrive niente. Perché: nella 29c un agente ha toccato un file
 *   fuori dal suo perimetro; e un agente lanciato da una sessione in modalità
 *   auto ne eredita i permessi, il suo `permissionMode` non conta.
 *   Mentre un worktree degli agenti ha il suo perimetro, nella radice non si
 *   scrive affatto: è l'albero di tutti, e un perimetro rimasto lì da una
 *   consegna vecchia lascerebbe passare un agente che sbaglia percorso (la
 *   revisione della #357).
 * - `sola-lettura` (esploratore) e `sola-lettura-senza-build` (revisore), su Bash
 *   e PowerShell: niente comandi che scrivono. Perché: `disallowedTools` toglie
 *   Edit e Write, ma con la shell si scrive lo stesso (lo dice la documentazione
 *   dei subagent).
 * - `shell-esecutore` (esecutore, su Bash e PowerShell): niente git che cambia il
 *   repository e niente scritture da shell dentro il progetto, che
 *   scavalcherebbero il perimetro.
 *
 * Esce con 2 e il motivo su stderr per bloccare: è il motivo che l'agente legge.
 * È un'euristica sui comandi, non un recinto: ferma gli errori, non un attacco.
 */
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const mode = process.argv[2];
// ⚠️ Chiusa in caso di guasto: un hook che si rompe esce con 1, e 1 non blocca.
// Una guardia rotta lascerebbe passare tutto senza dirlo (provato: la 29d).
process.on("uncaughtException", (error) => block(`la guardia si è rotta (${error?.message ?? error}): fermati e dillo all'orchestratore.`));

const input = JSON.parse(readFileSync(0, "utf8"));
const project = slash(process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd());
const WORKTREES = `${project}/.claude/worktrees`;

function slash(p) {
	return String(p).replace(/\\/g, "/").replace(/\/+$/, "");
}

/** Confronto senza maiuscole: su Windows `D:` e `d:` sono lo stesso disco. */
function under(child, parent) {
	const c = slash(child).toLowerCase();
	const p = slash(parent).toLowerCase();
	return c === p || c.startsWith(p + "/");
}

function block(reason) {
	process.stderr.write(`[guardia] ${reason}\n`);
	process.exit(2);
}

const TEMP_DIRS = [tmpdir(), process.env.TEMP, process.env.TMP, "/tmp"].filter(Boolean);
/** Temporaneo e fuori dal progetto: una cartella `temp/` dentro il progetto è il progetto. */
const isTemp = (p) => !under(p, project) && (TEMP_DIRS.some((d) => under(p, d)) || /(^|\/)(tmp|temp)\//i.test(slash(p)));
const TEMP_VAR = /^\$(\{)?(env:)?(TMP|TEMP|TMPDIR)\b/i;

// ── perimetro ──────────────────────────────────────────────────────────────

function globToRegExp(glob) {
	let re = "";
	for (let i = 0; i < glob.length; i++) {
		const ch = glob[i];
		if (ch === "*" && glob[i + 1] === "*") {
			re += ".*";
			i++;
			if (glob[i + 1] === "/") i++;
		} else if (ch === "*") re += "[^/]*";
		else if (ch === "?") re += "[^/]";
		else re += ch.replace(/[.+^${}()|[\]\\]/g, "\\$&");
	}
	return new RegExp(`^${re}$`, "i");
}

/**
 * La radice del worktree in cui cade un percorso, se è uno di quelli degli
 * agenti (`.claude/worktrees/<nome>/`). Perché: `CLAUDE_PROJECT_DIR` è la
 * cartella in cui è partita la sessione anche per un agente che lavora in un
 * worktree (provato dal vivo il 2026-12-25), e con un perimetro solo per la
 * radice due agenti in parallelo ne avrebbero uno in comune.
 */
function worktreeRoot(abs) {
	if (!under(abs, WORKTREES)) return null;
	const name = abs.slice(WORKTREES.length + 1).split("/")[0];
	return name ? `${WORKTREES}/${name}` : null;
}

/** I worktree degli agenti che hanno un perimetro: finché ce n'è uno, la radice è chiusa. */
function worktreesWithPerimeter() {
	if (!existsSync(WORKTREES)) return [];
	return readdirSync(WORKTREES).filter((name) => existsSync(path.join(WORKTREES, name, ".claude", "perimetro.txt")));
}

function checkPerimeter() {
	// NotebookEdit porta il percorso in `notebook_path`. Senza percorso non si sa
	// dove si scrive, e la guardia resta chiusa.
	const file = input.tool_input?.file_path ?? input.tool_input?.notebook_path;
	if (!file) block("non trovo il percorso del file da scrivere: fermati e dillo all'orchestratore.");
	const abs = slash(path.resolve(project, file));
	if (!under(abs, project)) {
		if (isTemp(abs)) return;
		block(`${abs} è fuori dal progetto e non è una cartella temporanea: chiedilo all'orchestratore nel resoconto.`);
	}
	// Su Windows «perimetro.txt.», «perimetro.txt » e «perimetro.txt::$DATA» aprono lo
	// stesso file del nome pulito: il confronto si fa sul nome che userebbe il disco.
	if (abs.slice(2).includes(":")) block(`${abs}: un «:» nel percorso apre uno stream nascosto di NTFS. Non si scrive.`);
	// In un worktree vale il perimetro di quel worktree, relativo alla sua radice.
	const root = worktreeRoot(abs) ?? project;
	const where = root === project ? "" : `${root.slice(project.length + 1)}/`;
	const rel = abs
		.slice(root.length + 1)
		.split("/")
		.map((segment) => segment.replace(/[. ]+$/, ""))
		.join("/");
	if (rel.toLowerCase() === ".claude/perimetro.txt") block("il perimetro lo scrive solo l'orchestratore.");
	if (root === project) {
		const busy = worktreesWithPerimeter();
		if (busy.length > 0) {
			block(
				`la radice è di tutti mentre lavorano agenti nei worktree (${busy.join(", ")}): qui non si scrive. Scrivi nel tuo worktree, o fermati e chiedilo all'orchestratore.`,
			);
		}
	}
	const list = path.join(root, ".claude", "perimetro.txt");
	if (!existsSync(list)) block(`manca ${where}.claude/perimetro.txt: senza perimetro non si scrive. Fermati e chiedilo all'orchestratore.`);
	const patterns = readFileSync(list, "utf8")
		.split(/\r?\n/)
		.map((l) => l.trim())
		.filter((l) => l && !l.startsWith("#"));
	if (patterns.some((p) => globToRegExp(slash(p)).test(rel))) return;
	block(`${rel} è fuori dal perimetro della consegna (${where}.claude/perimetro.txt). Non scriverlo: se ti serve, fermati e chiedilo nel resoconto.`);
}

// ── shell ──────────────────────────────────────────────────────────────────

const GIT_WRITES =
	/\bgit\s+(?:-C\s+\S+\s+)?(checkout|switch|stash(?!\s+(list|show)\b)|reset|commit|push|pull|merge|rebase|restore|clean|add|rm|mv|apply|am|cherry-pick|revert|tag(?!\s+(-l|--list)\b)|worktree|update-index|gc|prune|fetch)\b|\bgit\s+branch\s+-[dDmMcC]/i;
const FILE_WRITES =
	// In posizione di comando (all'inizio, dopo `;`, `&&`, `|`, `(`, `xargs`, `-c "`):
	// la parola cercata da `rg install` o `git grep "cp "` non è un comando.
	/(^\s*|[;&|(]\s*|\bxargs\s+(-\S+\s+)*|\s-c\s+["']\s*)(rm|rmdir|mv|cp|touch|mkdir|ln|chmod|truncate|dd|install|unlink)(\s|$)|\bsed\s+(-\w*\s+)*-i|\bperl\s+(-\w*\s+)*-i|\btee\s+(?!\/dev\/null)|\b(Set-Content|Add-Content|Out-File|Remove-Item|New-Item|Move-Item|Copy-Item|Rename-Item|Clear-Content)\b|\[System\.IO\.File\]::Write|\bwriteFileSync\b|\bfs\.(writeFile|appendFile|rm|unlink|rename|mkdir)/i;
const PACKAGE_WRITES = /\bnpm\s+(install|i|ci|uninstall|update|dedupe|link)\b|\bnpx\s+supabase\s+(db|migration|link|functions|secrets)\b|\bsupabase\s+db\s+push\b/i;
const BUILDS = /\bnext\s+build\b|\bnpm\s+run\s+(build|e2e:build|e2e:db|test:e2e)\b|\bplaywright\s+test\b/i;

/** Le redirezioni verso un file vero: non `2>&1`, non `/dev/null`, non `$null`, non le frecce. */
function redirectTargets(cmd) {
	const out = [];
	const re = /(^|[^0-9&>=\-<])>>?\s*("[^"]+"|'[^']+'|[^\s&|;)]+)/g;
	let m;
	while ((m = re.exec(cmd))) {
		const target = m[2].replace(/^["']|["']$/g, "");
		if (/^&\d$/.test(target) || /^(\/dev\/null|\$null|nul)$/i.test(target)) continue;
		out.push(target);
	}
	return out;
}

/**
 * Ogni percorso che il comando nomina è temporaneo, e ce n'è almeno uno. Guarda
 * i percorsi, non le parole: un `# temp` in coda o una cartella `lib/temp/`
 * non fanno di una scrittura nel progetto una scrittura temporanea.
 */
function onlyTempPaths(cmd) {
	const paths = cmd
		.split(/[\s;&|()<>]+/)
		.map((t) => t.replace(/^["']+|["']+$/g, ""))
		.filter((t) => t && !t.startsWith("-") && /[/\\.]/.test(t) && !/^\d+$/.test(t));
	return paths.length > 0 && paths.every((t) => TEMP_VAR.test(t) || isTemp(slash(path.resolve(project, t))));
}

function checkShell({ readOnly, noBuild }) {
	const cmd = String(input.tool_input?.command ?? "");
	if (GIT_WRITES.test(cmd)) block("questo comando git cambia il repository o l'albero di lavoro: lo fa solo l'orchestratore.");
	if (PACKAGE_WRITES.test(cmd)) block("installare pacchetti o toccare il database lo decide l'orchestratore.");
	if (noBuild && BUILDS.test(cmd)) block("build ed e2e no: un altro agente può star costruendo in .next. Leggi il codice e usa `npm test`.");
	for (const target of redirectTargets(cmd)) {
		const abs = slash(path.resolve(project, target));
		if (isTemp(abs) || TEMP_VAR.test(target)) continue;
		if (readOnly || under(abs, project)) block(`la redirezione verso ${target} scrive un file: ${readOnly ? "sei in sola lettura" : "dentro il progetto si scrive solo con Edit e Write, nel perimetro"}. Usa una cartella temporanea o filtra l'output.`);
	}
	if (readOnly && FILE_WRITES.test(cmd)) block("questo comando scrive o sposta file, e sei in sola lettura.");
	if (!readOnly && FILE_WRITES.test(cmd) && !onlyTempPaths(cmd)) {
		block("dentro il progetto si scrive solo con Edit e Write, nel perimetro della consegna: niente scritture da shell. Per i file temporanei usa la cartella temporanea.");
	}
}

switch (mode) {
	case "perimetro":
		checkPerimeter();
		break;
	case "sola-lettura":
		checkShell({ readOnly: true, noBuild: false });
		break;
	case "sola-lettura-senza-build":
		checkShell({ readOnly: true, noBuild: true });
		break;
	case "shell-esecutore":
		checkShell({ readOnly: false, noBuild: false });
		break;
	default:
		block(`modo sconosciuto: ${mode}`);
}
process.exit(0);
