/**
 * sandbox-runner.js — führt eingesandten Code mit Tests isoliert aus.
 *
 * Prototyp-Isolation: eigener Prozess, temporäres Verzeichnis, striktes
 * Timeout, bereinigte Umgebungsvariablen, Output-Limit.
 * (Produktion: Container/microVM pro Run, ohne Netzwerk. Siehe README.)
 */
const { execFile } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

const TIMEOUT_MS = 10_000;
const MAX_OUTPUT = 20_000; // Zeichen pro Stream
const MAX_CODE_SIZE = 100_000;

const LANGUAGES = {
  python: {
    codeFile: "code.py",
    testFile: "test_code.py",
    cmd: (dir) => ["python3", ["-I", path.join(dir, "test_code.py")]],
  },
  node: {
    codeFile: "code.js",
    testFile: "test.js",
    cmd: (dir) => ["node", [path.join(dir, "test.js")]],
  },
};

function truncate(s) {
  if (!s) return "";
  return s.length > MAX_OUTPUT ? s.slice(0, MAX_OUTPUT) + "\n…[gekürzt]" : s;
}

/**
 * @param {{language: string, code: string, tests: string}} job
 * @returns {Promise<object>} strukturiertes Urteil
 */
async function runJob(job) {
  const lang = LANGUAGES[job.language];
  if (!lang) {
    return { verdict: "error", error: `Unbekannte Sprache: ${job.language}. Unterstützt: ${Object.keys(LANGUAGES).join(", ")}` };
  }
  if (typeof job.code !== "string" || typeof job.tests !== "string") {
    return { verdict: "error", error: "Felder 'code' und 'tests' (Strings) sind erforderlich." };
  }
  if (job.code.length > MAX_CODE_SIZE || job.tests.length > MAX_CODE_SIZE) {
    return { verdict: "error", error: `Code/Tests zu groß (max. ${MAX_CODE_SIZE} Zeichen).` };
  }

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "verify402-"));
  const started = Date.now();
  try {
    await fs.writeFile(path.join(dir, lang.codeFile), job.code, "utf8");
    await fs.writeFile(path.join(dir, lang.testFile), job.tests, "utf8");

    const [bin, args] = lang.cmd(dir);
    const result = await new Promise((resolve) => {
      execFile(
        bin,
        args,
        {
          cwd: dir,
          timeout: TIMEOUT_MS,
          killSignal: "SIGKILL",
          maxBuffer: 1024 * 1024,
          env: { PATH: process.env.PATH, HOME: dir, TMPDIR: dir },
        },
        (err, stdout, stderr) => {
          const timedOut = err && err.killed;
          resolve({
            exitCode: err ? (typeof err.code === "number" ? err.code : 1) : 0,
            timedOut: Boolean(timedOut),
            stdout: truncate(stdout),
            stderr: truncate(stderr),
          });
        },
      );
    });

    const durationMs = Date.now() - started;
    if (result.timedOut) {
      return { verdict: "fail", reason: `Timeout nach ${TIMEOUT_MS} ms (Endlosschleife?)`, durationMs, ...result };
    }
    return {
      verdict: result.exitCode === 0 ? "pass" : "fail",
      reason: result.exitCode === 0 ? "Alle Tests bestanden." : `Tests fehlgeschlagen (Exit-Code ${result.exitCode}).`,
      durationMs,
      ...result,
    };
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

module.exports = { runJob };
