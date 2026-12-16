import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analisarTrace } from "../src/trace.ts";
import { relatorioDemo, resumoTexto, TRACE_DEMO } from "../src/demo.ts";
import { graficoSVG } from "../src/grafico.ts";

test("demo: árvore, duração e caminho crítico", () => {
  const r = relatorioDemo();
  assert.equal(r.total_spans, 11);
  assert.equal(r.duracao_total_ms, 820);
  assert.deepEqual(r.caminho_critico, ["s1", "s4", "s7", "s9"]);
  assert.deepEqual(r.orfaos, ["s11"]);
});

test("demo: gargalo é o banco de pagamentos com tempo próprio", () => {
  const r = relatorioDemo();
  assert.equal(r.gargalos[0].servico, "banco-pagamentos");
  assert.equal(r.gargalos[0].tempo_proprio_ms, 380);
  assert.equal(r.gargalos[0].pct_do_total, 46.3);
  const pedidos = r.spans.find((s) => s.id === "s4")!;
  assert.equal(pedidos.tempo_proprio_ms, 50);
});

test("demo: origem do erro e propagação para os ancestrais", () => {
  const r = relatorioDemo();
  assert.equal(r.origem_do_erro, "s9");
  assert.equal(r.erros.length, 2);
  const afetados = r.spans.filter((s) => s.afetado_por_erro).map((s) => s.id).sort();
  assert.deepEqual(afetados, ["s1", "s4", "s7"]);
});

test("exemplo/trace.json é idêntico à demo embutida", () => {
  const arquivo = JSON.parse(readFileSync(new URL("../exemplo/trace.json", import.meta.url), "utf8"));
  assert.deepEqual(arquivo, JSON.parse(JSON.stringify(TRACE_DEMO)));
});

test("tempo próprio desconta filhos sobrepostos sem contar duas vezes", () => {
  const r = analisarTrace({ spans: [
    { id: "a", servico: "api", operacao: "GET /", inicio_ms: 0, duracao_ms: 100 },
    { id: "b", pai: "a", servico: "db", operacao: "SELECT", inicio_ms: 10, duracao_ms: 50 },
    { id: "c", pai: "a", servico: "cache", operacao: "GET", inicio_ms: 40, duracao_ms: 50 },
  ] });
  assert.equal(r.spans.find((s) => s.id === "a")!.tempo_proprio_ms, 20);
  assert.deepEqual(r.caminho_critico, ["a", "c"]);
});

test("aceita parent_id e lista pura de spans", () => {
  const r = analisarTrace([
    { id: "a", servico: "api", operacao: "GET /", inicio_ms: 0, duracao_ms: 10 },
    { id: "b", parent_id: "a", servico: "db", operacao: "SELECT", inicio_ms: 2, duracao_ms: 5 },
  ]);
  assert.equal(r.spans.find((s) => s.id === "b")!.profundidade, 1);
  assert.equal(r.erros.length, 0);
  assert.equal(r.origem_do_erro, null);
});

test("filho fora da janela do pai gera aviso de relógio", () => {
  const r = analisarTrace({ spans: [
    { id: "a", servico: "api", operacao: "GET /", inicio_ms: 0, duracao_ms: 50 },
    { id: "b", pai: "a", servico: "db", operacao: "SELECT", inicio_ms: 40, duracao_ms: 50 },
  ] });
  assert.ok(r.avisos.some((a) => a.includes("dessincronizados")));
});

test("trace inválido é rejeitado", () => {
  assert.throws(() => analisarTrace({ spans: [] }), /sem spans/);
  assert.throws(() => analisarTrace({ spans: [
    { id: "a", servico: "x", operacao: "y", inicio_ms: 0, duracao_ms: -1 },
  ] }), /duracao_ms inválida/);
  assert.throws(() => analisarTrace({ spans: [
    { id: "a", servico: "x", operacao: "y", inicio_ms: 0, duracao_ms: 1 },
    { id: "a", servico: "x", operacao: "y", inicio_ms: 0, duracao_ms: 1 },
  ] }), /duplicado/);
});

test("demo e gráfico são determinísticos", () => {
  assert.equal(resumoTexto(relatorioDemo()), resumoTexto(relatorioDemo()));
  assert.equal(graficoSVG(), graficoSVG());
  assert.match(graficoSVG(), /banco-pagamentos/);
});
