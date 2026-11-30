import type http from "node:http";
import { z } from "zod";
import type { LampConfig } from "./config.ts";
import type { DiscoveredDevice } from "./govee.ts";

/**
 * Lampen einrichten im Browser (statt `node bridge/setup.ts`): http://127.0.0.1:8787/lampen auf dem Pi.
 * Listet die gefundenen Govee-Lampen, lässt eine blinken, nimmt Name und Rolle an und speichert config.json.
 *
 * Schutz: nur über die lokale Adresse (Host 127.0.0.1/localhost – fremde Seiten können per DNS-Rebinding sonst den
 * Host-Namen auf 127.0.0.1 zeigen lassen); Änderungen nur als JSON (Formular-Posts fremder Seiten scheitern) und nur
 * ohne fremde Herkunft.
 */
export type LampAdmin = {
  list(): Promise<{ lamps: LampConfig[]; found: DiscoveredDevice[] }>;
  blink(id: string): Promise<boolean>;
  save(lamps: LampConfig[]): Promise<void>;
};

const roles = ["puls", "akzent", "grund"] as const;
export const saveBody = z.object({
  lamps: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(40),
        role: z.enum(roles),
        id: z
          .string()
          .regex(/^[0-9A-Fa-f:]{8,40}$/)
          .optional(),
        sku: z
          .string()
          .regex(/^[A-Za-z0-9]{3,12}$/)
          .optional(),
        ip: z
          .string()
          .regex(/^\d{1,3}(\.\d{1,3}){3}$/)
          .optional(),
      }),
    )
    .min(1)
    .max(20),
});
const blinkBody = z.object({ id: z.string().regex(/^[0-9A-Fa-f:]{8,40}$/) });

/** Nur lokale Aufrufe: Host muss 127.0.0.1/localhost sein, Herkunft fehlt oder ist dieselbe Seite */
export function isLocalRequest(headers: http.IncomingHttpHeaders, port: number): boolean {
  const host = headers.host ?? "";
  const local = [`127.0.0.1:${port}`, `localhost:${port}`];
  if (!local.includes(host)) return false;
  const origin = headers.origin;
  return !origin || local.some((h) => origin === `http://${h}`);
}

async function readJson(req: http.IncomingMessage, max = 16_384): Promise<unknown> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > max) throw new Error("zu groß");
    chunks.push(c as Buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

/** Anfragen unter /lampen beantworten; false = nicht zuständig */
export async function handleLampAdmin(req: http.IncomingMessage, res: http.ServerResponse, admin: LampAdmin, port: number) {
  const url = req.url ?? "";
  if (url !== "/lampen" && !url.startsWith("/lampen/")) return false;
  const send = (status: number, body: unknown, type = "application/json; charset=utf-8") => {
    res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "X-Frame-Options": "DENY" });
    res.end(typeof body === "string" ? body : JSON.stringify(body));
  };
  if (!isLocalRequest(req.headers, port)) return (send(403, { error: "Nur direkt am Gerät (http://127.0.0.1)." }), true);
  try {
    if (req.method === "GET" && url === "/lampen") return (send(200, ADMIN_PAGE, "text/html; charset=utf-8"), true);
    if (req.method === "GET" && url === "/lampen/daten") return (send(200, await admin.list()), true);
    const json = (req.headers["content-type"] ?? "").startsWith("application/json");
    if (req.method === "POST" && json && url === "/lampen/blinken") {
      const b = blinkBody.safeParse(await readJson(req));
      if (!b.success) return (send(400, { error: "Ungültige Lampe." }), true);
      return (send(200, { ok: await admin.blink(b.data.id) }), true);
    }
    if (req.method === "POST" && json && url === "/lampen") {
      const b = saveBody.safeParse(await readJson(req));
      if (!b.success) return (send(400, { error: "Ungültige Angaben (Name, Rolle, mindestens eine Lampe)." }), true);
      const names = new Set(b.data.lamps.map((l) => l.name.toLowerCase()));
      if (names.size !== b.data.lamps.length) return (send(400, { error: "Jeder Name nur einmal." }), true);
      await admin.save(b.data.lamps);
      return (send(200, { ok: true }), true);
    }
    return (send(405, { error: "Nicht erlaubt." }), true);
  } catch (e) {
    return (send(500, { error: (e as Error).message.slice(0, 200) }), true);
  }
}

/** Die Seite selbst – ohne externe Dateien, Texte nur per textContent (keine Einschleusung über Gerätenamen) */
export const ADMIN_PAGE = `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lampen einrichten – Sonic Stage</title>
<style>
body{font:18px system-ui,sans-serif;background:#0b0b12;color:#fff;margin:0;padding:24px;max-width:760px}
h1{margin:0 0 8px}p{color:#bbb}.lamp{display:flex;flex-wrap:wrap;gap:10px;align-items:center;background:#1a1a26;border-radius:14px;padding:14px;margin:10px 0}
.meta{flex:1 1 180px;color:#aaa;font-size:15px}input,select,button{font:inherit;border-radius:10px;border:0;padding:10px 14px}
input,select{background:#2a2a3a;color:#fff}button{background:#fff;color:#000;font-weight:600;cursor:pointer}button.sek{background:#2a2a3a;color:#fff}
#msg{min-height:1.5em}.ok{color:#7ee787}.err{color:#ff7b72}label{display:flex;gap:6px;align-items:center;color:#ccc}
</style></head><body>
<h1>Lampen einrichten</h1>
<p>„Blinken“ lässt die Lampe kurz pink/türkis leuchten. Rollen: <b>puls</b> springt mit dem Beat, <b>akzent</b> folgt der Show, <b>grund</b> bleibt ruhig in der Cover-Farbe.</p>
<div id="lamps">Suche Lampen …</div>
<p><button id="save">Speichern</button> <button class="sek" id="reload">Neu suchen</button> <a href="#" id="back" style="color:#9de6ff">Zurück zum Dashboard</a></p>
<p id="msg" role="status"></p>
<script>
const ROLES=["puls","akzent","grund"];let rows=[];
const el=(t,p={})=>Object.assign(document.createElement(t),p);
const msg=(t,ok)=>{const m=document.getElementById("msg");m.textContent=t;m.className=ok?"ok":"err"};
async function load(){
  const box=document.getElementById("lamps");box.textContent="Suche Lampen …";
  const d=await fetch("/lampen/daten").then(r=>r.json());rows=[];box.textContent="";
  const known=id=>d.lamps.find(l=>l.id&&l.id.toUpperCase()===id.toUpperCase());
  const items=[...d.found.map(f=>({f,l:known(f.id)})),...d.lamps.filter(l=>!l.id||!d.found.some(f=>f.id.toUpperCase()===l.id.toUpperCase())).map(l=>({f:null,l}))];
  if(!items.length){box.textContent="Keine Lampe gefunden – LAN-Steuerung in der Govee-App eingeschaltet?";return}
  for(const {f,l} of items){
    const row=el("div",{className:"lamp"});
    const meta=el("div",{className:"meta"});meta.textContent=f?(f.sku+" · "+f.ip):((l.sku||"")+" · "+(l.ip?l.ip:"nicht gefunden"));
    const name=el("input",{value:(l&&l.name)||(f&&f.sku)||"",maxLength:40,ariaLabel:"Name"});
    const role=el("select",{ariaLabel:"Rolle"});for(const r of ROLES)role.append(el("option",{value:r,textContent:r}));role.value=(l&&l.role)||"akzent";
    const use=el("input",{type:"checkbox",checked:true});const lab=el("label");lab.append(use,"verwenden");
    row.append(meta,name,role,lab);
    if(f){const b=el("button",{className:"sek",textContent:"Blinken"});b.onclick=()=>fetch("/lampen/blinken",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:f.id})});row.append(b)}
    box.append(row);rows.push({f,l,name,role,use});
  }
}
document.getElementById("save").onclick=async()=>{
  const lamps=rows.filter(r=>r.use.checked).map(r=>({name:r.name.value.trim(),role:r.role.value,...(r.f?{id:r.f.id,sku:r.f.sku}:{}),...(!r.f&&r.l?.id?{id:r.l.id}:{}),...(!r.f&&r.l?.sku?{sku:r.l.sku}:{}),...(!r.f&&r.l?.ip?{ip:r.l.ip}:{})}));
  const res=await fetch("/lampen",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({lamps})});
  const b=await res.json().catch(()=>({}));res.ok?msg("Gespeichert – die Lampen folgen sofort der neuen Zuordnung.",true):msg(b.error||"Speichern fehlgeschlagen.")
};
document.getElementById("reload").onclick=()=>load().catch(()=>msg("Suche fehlgeschlagen."));
document.getElementById("back").onclick=e=>{e.preventDefault();history.length>1?history.back():msg("Im Kiosk: Seite neu laden.")};
load().catch(()=>msg("Bridge nicht erreichbar."));
</script></body></html>`;
