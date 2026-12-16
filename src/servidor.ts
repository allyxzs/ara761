import { createServer, type Server } from "node:http";
import { analisarTrace } from "./trace.ts";
import { relatorioDemo } from "./demo.ts";
import { paginaHTML } from "./pagina.ts";

export const PORTA = 7610;

function json(res: import("node:http").ServerResponse, valor: unknown, status = 200): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(valor, null, 2));
}

export function criarServidor(): Server {
  return createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (url.pathname === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(paginaHTML());
    } else if (url.pathname === "/api/health") {
      json(res, { ok: true, agente: "ara761", versao: "1.0.0", porta: PORTA });
    } else if (url.pathname === "/api/demo") {
      json(res, relatorioDemo());
    } else if (url.pathname === "/api/analisar" && req.method === "POST") {
      let corpo = "";
      req.on("data", (c) => { corpo += c; if (corpo.length > 2_000_000) req.destroy(); });
      req.on("end", () => {
        try {
          json(res, analisarTrace(JSON.parse(corpo)));
        } catch (e) {
          json(res, { erro: `trace inválido: ${(e as Error).message}` }, 400);
        }
      });
    } else {
      json(res, { erro: "não encontrado" }, 404);
    }
  });
}

export function servir(): void {
  criarServidor().listen(PORTA, "127.0.0.1", () =>
    console.log(`ARA 761 Observabilidade Distribuída em http://127.0.0.1:${PORTA} (só localhost)`));
}
