// Startet nach dem Screenshot-Bot-Commit alle Workflows mit Pflicht-Checks für den Branch. Commits mit dem
// Workflow-Token lösen selbst keine Workflows aus – ohne diese Starts bliebe der PR im Branch-Schutz hängen
// (Lint/Build, CodeQL und Gitleaks fehlten auf dem neuen Stand).
const { GITHUB_TOKEN, REPO, REF } = process.env;
if (!GITHUB_TOKEN || !REPO || !REF) throw new Error("GITHUB_TOKEN, REPO und REF müssen gesetzt sein");

/** Workflows mit Pflicht-Checks (Regelwerk „main“): CI, E2E, CodeQL, Sicherheit (Gitleaks) */
export const WORKFLOWS = ["ci.yml", "e2e.yml", "codeql.yml", "security.yml"];

let failed = false;
for (const wf of WORKFLOWS) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${wf}/dispatches`, {
    method: "POST",
    headers: { Authorization: `Bearer ${GITHUB_TOKEN}`, Accept: "application/vnd.github+json" },
    body: JSON.stringify({ ref: REF }),
  });
  console.log(`${wf} gestartet:`, res.status);
  if (res.status !== 204) failed = true;
}
if (failed) process.exit(1);
