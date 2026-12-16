import { analisarTrace, type Relatorio } from "./trace.ts";

// Idêntico a exemplo/trace.json (conferido em teste). Data de referência
// fixa: 2026-12-15. Dados fictícios, demo determinística e offline.
export const TRACE_DEMO = {
  trace_id: "checkout-2026-12-15-001",
  spans: [
    { id: "s1", pai: null, servico: "gateway", operacao: "POST /checkout", inicio_ms: 0, duracao_ms: 820 },
    { id: "s2", pai: "s1", servico: "auth", operacao: "validar-token", inicio_ms: 10, duracao_ms: 80 },
    { id: "s3", pai: "s2", servico: "cache-sessoes", operacao: "GET sessao", inicio_ms: 15, duracao_ms: 20 },
    { id: "s4", pai: "s1", servico: "pedidos", operacao: "criar-pedido", inicio_ms: 100, duracao_ms: 700 },
    { id: "s5", pai: "s4", servico: "estoque", operacao: "reservar-itens", inicio_ms: 120, duracao_ms: 140 },
    { id: "s6", pai: "s4", servico: "precos", operacao: "calcular-total", inicio_ms: 270, duracao_ms: 60 },
    { id: "s7", pai: "s4", servico: "pagamento", operacao: "cobrar-cartao", inicio_ms: 340, duracao_ms: 420, erro: true },
    { id: "s8", pai: "s7", servico: "antifraude", operacao: "avaliar-risco", inicio_ms: 350, duracao_ms: 90 },
    { id: "s9", pai: "s7", servico: "banco-pagamentos", operacao: "INSERT cobrancas", inicio_ms: 360, duracao_ms: 380, erro: true },
    { id: "s10", pai: "s4", servico: "notificacoes", operacao: "enviar-recibo", inicio_ms: 765, duracao_ms: 30 },
    { id: "s11", pai: "span-perdido", servico: "metricas", operacao: "publicar-evento", inicio_ms: 200, duracao_ms: 30 },
  ],
};

export function relatorioDemo(): Relatorio {
  return analisarTrace(TRACE_DEMO);
}

export function resumoTexto(r: Relatorio): string {
  const porId = new Map(r.spans.map((s) => [s.id, s]));
  const linhas = [
    `Trace ${r.trace_id}: ${r.total_spans} spans · ${r.servicos.length} serviços · ${r.duracao_total_ms} ms no total`,
    `Caminho crítico: ${r.caminho_critico.map((id) => porId.get(id)!.servico).join(" → ")}`,
    "Gargalos (tempo próprio):",
    ...r.gargalos.map(
      (g, i) => `  ${i + 1}. ${g.servico} · ${g.operacao} — ${g.tempo_proprio_ms} ms (${g.pct_do_total}% do trace)`,
    ),
  ];
  if (r.erros.length) {
    const origem = porId.get(r.origem_do_erro!)!;
    const afetados = r.spans.filter((s) => s.afetado_por_erro).map((s) => s.servico);
    linhas.push(
      `Erros: ${r.erros.length} span(s) — origem em ${origem.servico} (${origem.operacao}), propagado para ${afetados.join(", ")}`,
    );
  } else {
    linhas.push("Erros: nenhum span com erro");
  }
  for (const aviso of r.avisos) linhas.push(`Aviso: ${aviso}`);
  linhas.push("Árvore de spans:");
  const desenhar = (id: string, prefixo: string) => {
    const s = porId.get(id)!;
    linhas.push(
      `${prefixo}${s.servico} · ${s.operacao} — ${s.duracao_ms} ms (próprio ${s.tempo_proprio_ms} ms)${s.erro ? " ✗ ERRO" : ""}${s.orfao ? " (órfão)" : ""}`,
    );
    for (const f of s.filhos) desenhar(f, prefixo + "  ");
  };
  for (const raiz of r.raizes) desenhar(raiz, "  ");
  return linhas.join("\n") + "\n";
}
