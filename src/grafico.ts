import { relatorioDemo } from "./demo.ts";

// Carta celeste determinística: cada span é uma estrela (x = meio do span
// no tempo, y = profundidade, brilho = tempo próprio), linhas ligam pai e
// filho, o caminho crítico é a constelação dourada e o erro é a estrela
// vermelha. Byte a byte igual a cada geração.
export function graficoSVG(): string {
  const r = relatorioDemo();
  const porId = new Map(r.spans.map((s) => [s.id, s]));
  const maxProf = Math.max(...r.spans.map((s) => s.profundidade));
  const pos = (id: string): [number, number] => {
    const s = porId.get(id)!;
    const meio = s.inicio_ms + s.duracao_ms / 2;
    const x = 70 + Math.round((meio / r.duracao_total_ms) * 580);
    const y = 110 + Math.round((s.profundidade / Math.max(maxProf, 1)) * 190);
    return [x, y];
  };
  const partes = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="400" viewBox="0 0 720 400">`,
    `<rect width="720" height="400" fill="#0b1026"/>`,
    `<circle cx="90" cy="70" r="1.6" fill="#cdd7ff"/><circle cx="640" cy="56" r="1.4" fill="#cdd7ff"/>` +
      `<circle cx="520" cy="330" r="1.5" fill="#8fa3d9"/><circle cx="150" cy="345" r="1.3" fill="#8fa3d9"/>` +
      `<circle cx="330" cy="64" r="1.2" fill="#cdd7ff"/><circle cx="690" cy="300" r="1.4" fill="#8fa3d9"/>`,
    `<text x="24" y="36" font-family="Georgia,serif" font-size="20" fill="#e8ecff">ARA 761 — constelação do trace ${r.trace_id}</text>`,
    `<text x="24" y="58" font-family="monospace" font-size="13" fill="#9fb0e0">${r.total_spans} spans · ${r.duracao_total_ms} ms · caminho crítico em dourado · erro em vermelho</text>`,
  ];
  for (const s of r.spans) {
    if (!s.pai) continue;
    const [x1, y1] = pos(s.pai);
    const [x2, y2] = pos(s.id);
    const critico = r.caminho_critico.includes(s.pai) && r.caminho_critico.includes(s.id);
    partes.push(
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${critico ? "#f2c14e" : "#46589c"}" stroke-width="${critico ? 3 : 1.5}"/>`,
    );
  }
  for (const s of r.spans) {
    const [x, y] = pos(s.id);
    const raio = 4 + Math.round(Math.sqrt(s.tempo_proprio_ms));
    const cor = s.erro ? "#ff5a4e" : r.caminho_critico.includes(s.id) ? "#f2c14e" : "#dbe4ff";
    partes.push(`<circle cx="${x}" cy="${y}" r="${raio}" fill="${cor}"/>`);
    partes.push(
      `<text x="${x}" y="${y + raio + 14}" text-anchor="middle" font-family="monospace" font-size="11" fill="#cdd7ff">${s.servico}</text>`,
    );
  }
  partes.push(
    `<text x="24" y="378" font-family="monospace" font-size="12" fill="#9fb0e0">gargalo: ${r.gargalos[0].servico} ${r.gargalos[0].tempo_proprio_ms} ms (${r.gargalos[0].pct_do_total}%) · origem do erro: ${porId.get(r.origem_do_erro!)!.servico}</text>`,
    "</svg>",
    "",
  );
  return partes.join("\n");
}
