import http from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LampController } from "../../bridge/controller.ts";
import { isLocalRequest, type LampAdmin } from "../../bridge/lamp-admin.ts";
import { createBridgeServer } from "../../bridge/server.ts";

type Res = { status: number; body: string };
function request(
  port: number,
  path: string,
  opts: { method?: string; host?: string; origin?: string; json?: unknown; type?: string } = {},
) {
  return new Promise<Res>((resolve, reject) => {
    const body = opts.json === undefined ? undefined : JSON.stringify(opts.json);
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        path,
        method: opts.method ?? "GET",
        headers: {
          host: opts.host ?? `127.0.0.1:${port}`,
          ...(opts.origin ? { origin: opts.origin } : {}),
          ...(body ? { "content-type": opts.type ?? "application/json", "content-length": Buffer.byteLength(body) } : {}),
        },
      },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body: data }));
      },
    );
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

describe("Lampen im Browser einrichten (Bridge)", () => {
  let close: (() => Promise<void>) | undefined;
  afterEach(async () => close?.());

  async function start() {
    const admin: LampAdmin = {
      list: vi.fn(async () => ({
        lamps: [{ name: "Strip", role: "puls" as const, id: "AA:BB:CC:DD" }],
        found: [{ id: "AA:BB:CC:DD", ip: "192.168.1.5", sku: "H61A2" }],
      })),
      blink: vi.fn(async () => true),
      save: vi.fn(async () => undefined),
    };
    const server = await createBridgeServer({
      port: 0,
      allowedOrigins: ["https://dash.example"],
      controller: new LampController([], () => undefined),
      lampAdmin: admin,
    });
    close = server.close;
    return { port: server.port, admin };
  }

  it("Seite und Daten nur über die lokale Adresse", async () => {
    const { port } = await start();
    const page = await request(port, "/lampen");
    expect(page.status).toBe(200);
    expect(page.body).toContain("Lampen einrichten");
    expect(page.body).not.toMatch(/<script[^>]+src=/); // keine externen Skripte
    expect(JSON.parse((await request(port, "/lampen/daten")).body).found[0].sku).toBe("H61A2");
    expect((await request(port, "/lampen", { host: "evil.example" })).status).toBe(403); // DNS-Rebinding
    expect((await request(port, "/lampen/daten", { origin: "https://evil.example" })).status).toBe(403);
  });

  it("Speichern nur als JSON, ohne fremde Herkunft, mit gültigen Angaben", async () => {
    const { port, admin } = await start();
    const lamps = [
      { name: "Strip", role: "puls", id: "AA:BB:CC:DD", sku: "H61A2" },
      { name: "Tisch", role: "grund", ip: "192.168.1.9" },
    ];
    expect((await request(port, "/lampen", { method: "POST", json: { lamps }, type: "text/plain" })).status).toBe(405);
    expect((await request(port, "/lampen", { method: "POST", json: { lamps }, origin: "https://dash.example" })).status).toBe(
      403,
    );
    expect((await request(port, "/lampen", { method: "POST", json: { lamps: [] } })).status).toBe(400);
    expect(
      (await request(port, "/lampen", { method: "POST", json: { lamps: [lamps[0], { ...lamps[1], name: "strip" }] } })).status,
    ).toBe(400); // doppelter Name
    expect(
      (await request(port, "/lampen", { method: "POST", json: { lamps: [{ ...lamps[1], ip: "x; rm -rf /" }] } })).status,
    ).toBe(400);
    const ok = await request(port, "/lampen", { method: "POST", json: { lamps } });
    expect(ok.status).toBe(200);
    expect(admin.save).toHaveBeenCalledWith(lamps);
    expect((await request(port, "/lampen/blinken", { method: "POST", json: { id: "AA:BB:CC:DD" } })).status).toBe(200);
    expect(admin.blink).toHaveBeenCalledWith("AA:BB:CC:DD");
  });

  it("lokale Prüfung", () => {
    expect(isLocalRequest({ host: "localhost:8787" }, 8787)).toBe(true);
    expect(isLocalRequest({ host: "127.0.0.1:8787", origin: "http://127.0.0.1:8787" }, 8787)).toBe(true);
    expect(isLocalRequest({ host: "127.0.0.1:8788" }, 8787)).toBe(false);
    expect(isLocalRequest({ host: "127.0.0.1:8787", origin: "null" }, 8787)).toBe(false);
  });
});
