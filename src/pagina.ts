import { relatorioDemo } from "./demo.ts";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Carta celeste de observatório: céu noturno, spans como estrelas ligadas
// por linhas de constelação, caminho crítico dourado, erro vermelho.
export function paginaHTML(): string {
  const r = relatorioDemo();
  const porId = new Map(r.spans.map((s) => [s.id, s]));
  const maxProf = Math.max(...r.spans.map((s) => s.profundidade));
  const pos = (id: string): [number, number] => {
    const s = porId.get(id)!;
    const x = 6 + ((s.inicio_ms + s.duracao_ms / 2) / r.duracao_total_ms) * 88;
    const y = 14 + (s.profundidade / Math.max(maxProf, 1)) * 68;
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  };
  const linhas = r.spans
    .filter((s) => s.pai)
    .map((s) => {
      const [x1, y1] = pos(s.pai!);
      const [x2, y2] = pos(s.id);
      const critico = r.caminho_critico.includes(s.pai!) && r.caminho_critico.includes(s.id);
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${critico ? "critica" : "ligacao"}"/>`;
    })
    .join("");
  const estrelas = r.spans
    .map((s) => {
      const [x, y] = pos(s.id);
      const raio = 0.7 + Math.sqrt(s.tempo_proprio_ms) / 9;
      const classe = s.erro ? "erro" : r.caminho_critico.includes(s.id) ? "critica" : "comum";
      return `<g class="estrela ${classe}"><circle cx="${x}" cy="${y}" r="${raio.toFixed(2)}"/><text x="${x}" y="${(y + 5.5).toFixed(1)}">${esc(s.servico)}</text></g>`;
    })
    .join("");
  const gargalos = r.gargalos
    .map((g, i) => `<li><b>${i + 1}. ${esc(g.servico)}</b> · ${esc(g.operacao)} — ${g.tempo_proprio_ms} ms (${g.pct_do_total}% do trace)</li>`)
    .join("");
  const arvore: string[] = [];
  const desenhar = (id: string, nivel: number) => {
    const s = porId.get(id)!;
    arvore.push(
      `<li style="margin-left:${nivel * 22}px">${s.erro ? "✗" : "✦"} <b>${esc(s.servico)}</b> ${esc(s.operacao)} — ${s.duracao_ms} ms (próprio ${s.tempo_proprio_ms} ms)${s.orfao ? " · órfão" : ""}</li>`,
    );
    for (const f of s.filhos) desenhar(f, nivel + 1);
  };
  for (const raiz of r.raizes) desenhar(raiz, 0);

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>ARA 761 — Observabilidade Distribuída</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#070b1d;color:#e8ecff;font-family:Georgia,'Times New Roman',serif}
.carta{max-width:1040px;margin:0 auto;padding:28px 16px 48px}
h1{margin:0;font-weight:normal;letter-spacing:2px}.sub{color:#9fb0e0;font-style:italic}
.ceu{background:radial-gradient(ellipse at 70% 20%,#16204d 0,#0b1026 55%,#070b1d 100%);border:1px solid #2c3a75;border-radius:50%/12px;padding:18px 10px 6px;margin:22px 0;box-shadow:inset 0 0 60px #000}
svg{width:100%;height:auto;display:block}
.ligacao{stroke:#46589c;stroke-width:.35}.critica{stroke:#f2c14e;stroke-width:.7}
.estrela circle{fill:#dbe4ff}.estrela.critica circle{fill:#f2c14e}.estrela.erro circle{fill:#ff5a4e}
.estrela text{fill:#cdd7ff;font-family:'Courier New',monospace;font-size:2.6px;text-anchor:middle}
.legenda{text-align:center;color:#9fb0e0;font-family:'Courier New',monospace;font-size:13px;padding-bottom:10px}
.painel{background:#0e1533;border:1px solid #2c3a75;border-radius:10px;padding:16px 22px;margin:16px 0}
ul{line-height:1.9;list-style:none;padding-left:6px}code{color:#f2c14e}
textarea{width:100%;min-height:130px;background:#070b1d;color:#e8ecff;border:1px solid #2c3a75;font-family:monospace;padding:10px}
button{background:#f2c14e;color:#1a1405;border:0;padding:10px 20px;font-size:15px;border-radius:20px;cursor:pointer;font-family:Georgia,serif}
pre{background:#070b1d;padding:14px;overflow-x:auto;border-radius:6px;font-size:13px}
footer{text-align:center;color:#9fb0e0;font-size:13px}
</style></head><body><div class="carta">
<h1>✦ ARA 761 · Observabilidade Distribuída</h1>
<p class="sub">Cada requisição é uma constelação: spans são estrelas, o caminho crítico é a linha dourada e o erro, a estrela vermelha. Carta celeste local — nada sai da máquina.</p>
<div class="ceu"><svg viewBox="0 0 100 92" role="img" aria-label="constelação de spans do trace de demonstração">${linhas}${estrelas}</svg>
<p class="legenda">trace ${esc(r.trace_id)} · ${r.total_spans} spans · ${r.duracao_total_ms} ms · brilho = tempo próprio</p></div>
<section class="painel"><h2>Estrelas mais pesadas (gargalos)</h2><ul>${gargalos}</ul>
<p>Caminho crítico: <code>${r.caminho_critico.map((id) => esc(porId.get(id)!.servico)).join(" → ")}</code> ·
origem do erro: <b>${esc(porId.get(r.origem_do_erro!)!.servico)}</b></p></section>
<section class="painel"><h2>Árvore de spans</h2><ul>${arvore.join("")}</ul></section>
<section class="painel"><h2>Aponte o telescópio para outro trace</h2>
<textarea id="trace" placeholder='{"spans":[{"id":"a","servico":"api","operacao":"GET /","inicio_ms":0,"duracao_ms":120}]}'></textarea>
<p><button id="btn">Mapear constelação</button> <span id="resumo"></span></p>
<pre id="saida">O relatório do trace aparece aqui.</pre></section>
<footer>ARA 761 · porta 7610 · só 127.0.0.1</footer></div>
<script>
document.getElementById('btn').onclick=async()=>{
 const bruto=document.getElementById('trace').value;
 let corpo; try{corpo=JSON.parse(bruto);}catch(e){document.getElementById('resumo').textContent='JSON inválido';return;}
 const r=await fetch('/api/analisar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(corpo)});
 const d=await r.json();
 document.getElementById('resumo').textContent=d.erro?d.erro:(d.total_spans+' spans · '+d.duracao_total_ms+' ms · gargalo '+d.gargalos[0].servico);
 document.getElementById('saida').textContent=JSON.stringify(d,null,2);
};
</script></body></html>`;
}
