import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const run = (...args: string[]) => spawnSync("bash", ["scripts/pi-setup.sh", ...args], { encoding: "utf8" });

describe("Pi-Setup-Skript (Trockenlauf)", () => {
  it("zeigt alle Schritte mit Adresse und Benutzer, verändert nichts", () => {
    const r = run("--trocken", "--url", "https://sonic.example.app/", "--user", "kiosk", "--ausgang", "HDMI-A-2");
    expect(r.status).toBe(0);
    const out = r.stdout;
    expect(out).toContain("TROCKENLAUF");
    expect(out).toContain("fonts-noto-cjk");
    expect(out).toContain('"AudioCaptureAllowedUrls": ["https://sonic.example.app"]'); // ohne Schrägstrich am Ende
    expect(out).toContain("/home/kiosk/.config/systemd/user/sonic-kiosk.service");
    expect(out).toMatch(/ExecStart=\S*chromium\S* --kiosk .* https:\/\/sonic\.example\.app$/m);
    expect(out).toContain("loginctl enable-linger kiosk");
    expect(out).toContain("User=kiosk");
    expect(out).toContain("HDMI-A-2");
  });

  it("ohne Bridge: kein Bridge-Dienst", () => {
    const r = run("--trocken", "--url", "https://sonic.example.app", "--ohne-bridge");
    expect(r.status).toBe(0);
    expect(r.stdout).not.toContain("sonic-bridge.service");
  });

  it("prüft die Eingaben", () => {
    expect(run("--trocken").status).toBe(1); // Adresse fehlt
    expect(run("--trocken", "--url", "http://unsicher.example").status).toBe(1);
    expect(run("--trocken", "--url", "https://x.example/pfad;rm -rf /").status).toBe(1);
    expect(run("--trocken", "--url", "https://x.example", "--user", "Root;x").status).toBe(1);
    expect(run("--trocken", "--url", "https://x.example", "--unbekannt").status).toBe(2);
  });
});
