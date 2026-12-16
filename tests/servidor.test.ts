import { test } from "node:test";
import assert from "node:assert/strict";
import { criarServidor } from "../src/servidor.ts";

test("health, demo, analisar e página via API", async () => {
  const srv = criarServidor();
  await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", ok));
  const porta = (srv.address() as { port: number }).port;
  try {
    const health = await (await fetch(`http://127.0.0.1:${porta}/api/health`)).json() as any;
    assert.equal(health.ok, true);
    assert.equal(health.agente, "ara761");
    assert.equal(health.porta, 7610);
    const demo = await (await fetch(`http://127.0.0.1:${porta}/api/demo`)).json() as any;
    assert.equal(demo.total_spans, 11);
    assert.equal(demo.gargalos[0].servico, "banco-pagamentos");
    const analisado = await (await fetch(`http://127.0.0.1:${porta}/api/analisar`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ spans: [
        { id: "a", servico: "api", operacao: "GET /", inicio_ms: 0, duracao_ms: 30 },
        { id: "b", pai: "a", servico: "db", operacao: "SELECT", inicio_ms: 5, duracao_ms: 20, erro: true },
      ] }),
    })).json() as any;
    assert.equal(analisado.origem_do_erro, "b");
    const pagina = await (await fetch(`http://127.0.0.1:${porta}/`)).text();
    assert.match(pagina, /Observabilidade Distribuída/);
    assert.match(pagina, /constelação/);
  } finally {
    srv.close();
  }
});
