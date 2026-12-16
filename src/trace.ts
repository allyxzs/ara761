// ARA 761 — Observabilidade Distribuída: núcleo de análise de traces.
// Monta a árvore de spans, calcula tempo próprio, caminho crítico,
// gargalos por serviço e propagação de erro. Só stdlib, offline.

export interface SpanEntrada {
  id: string;
  pai?: string | null;
  parent_id?: string | null;
  servico: string;
  operacao: string;
  inicio_ms: number;
  duracao_ms: number;
  erro?: boolean;
  atributos?: Record<string, unknown>;
}

export interface SpanAnalisado {
  id: string;
  pai: string | null;
  servico: string;
  operacao: string;
  inicio_ms: number;
  fim_ms: number;
  duracao_ms: number;
  tempo_proprio_ms: number;
  profundidade: number;
  erro: boolean;
  afetado_por_erro: boolean;
  orfao: boolean;
  filhos: string[];
}

export interface Relatorio {
  trace_id: string;
  total_spans: number;
  duracao_total_ms: number;
  servicos: { servico: string; spans: number; tempo_proprio_ms: number; erros: number }[];
  spans: SpanAnalisado[];
  raizes: string[];
  orfaos: string[];
  caminho_critico: string[];
  gargalos: { id: string; servico: string; operacao: string; tempo_proprio_ms: number; pct_do_total: number }[];
  erros: { id: string; servico: string; operacao: string }[];
  origem_do_erro: string | null;
  avisos: string[];
}

function arredondar(n: number): number {
  return Math.round(n * 10) / 10;
}

export function analisarTrace(entrada: unknown): Relatorio {
  const obj = (Array.isArray(entrada) ? { spans: entrada } : entrada) as {
    trace_id?: string;
    spans?: SpanEntrada[];
  };
  const brutos = obj?.spans;
  if (!Array.isArray(brutos) || brutos.length === 0) {
    throw new Error('trace sem spans: envie {"spans":[{id,servico,operacao,inicio_ms,duracao_ms}]}');
  }
  const avisos: string[] = [];
  const porId = new Map<string, SpanAnalisado>();
  for (const b of brutos) {
    const id = String(b.id ?? "");
    if (!id) throw new Error("span sem id");
    if (porId.has(id)) throw new Error(`span duplicado: ${id}`);
    const dur = Number(b.duracao_ms);
    const ini = Number(b.inicio_ms);
    if (!Number.isFinite(dur) || dur < 0) throw new Error(`duracao_ms inválida no span ${id}`);
    if (!Number.isFinite(ini)) throw new Error(`inicio_ms inválido no span ${id}`);
    porId.set(id, {
      id,
      pai: (b.pai ?? b.parent_id ?? null) as string | null,
      servico: String(b.servico ?? "desconhecido"),
      operacao: String(b.operacao ?? "sem-operação"),
      inicio_ms: ini,
      fim_ms: ini + dur,
      duracao_ms: dur,
      tempo_proprio_ms: dur,
      profundidade: 0,
      erro: Boolean(b.erro),
      afetado_por_erro: false,
      orfao: false,
      filhos: [],
    });
  }

  const raizes: string[] = [];
  const orfaos: string[] = [];
  for (const s of porId.values()) {
    if (s.pai && porId.has(s.pai) && s.pai !== s.id) {
      porId.get(s.pai)!.filhos.push(s.id);
    } else {
      if (s.pai) {
        s.orfao = true;
        orfaos.push(s.id);
        avisos.push(`span ${s.id} (${s.servico}) é órfão: pai ${s.pai} não veio no trace`);
      }
      s.pai = null;
      raizes.push(s.id);
    }
  }
  for (const s of porId.values()) {
    s.filhos.sort((a, b) => porId.get(a)!.inicio_ms - porId.get(b)!.inicio_ms || a.localeCompare(b));
  }
  raizes.sort((a, b) => porId.get(a)!.inicio_ms - porId.get(b)!.inicio_ms || a.localeCompare(b));

  // Profundidade + detecção de ciclo (span inalcançável a partir das raízes).
  const visitados = new Set<string>();
  const pilha: [string, number][] = raizes.map((r) => [r, 0]);
  while (pilha.length) {
    const [id, prof] = pilha.pop()!;
    if (visitados.has(id)) continue;
    visitados.add(id);
    porId.get(id)!.profundidade = prof;
    for (const f of porId.get(id)!.filhos) pilha.push([f, prof + 1]);
  }
  if (visitados.size < porId.size) {
    const presos = [...porId.keys()].filter((id) => !visitados.has(id));
    avisos.push(`ciclo ou pai circular envolvendo: ${presos.join(", ")} (tratados como raízes)`);
    for (const id of presos) {
      porId.get(id)!.pai = null;
      raizes.push(id);
    }
  }

  // Tempo próprio = duração menos o tempo coberto pelos filhos (clipado).
  for (const s of porId.values()) {
    let coberto = 0;
    const intervalos = s.filhos
      .map((f) => porId.get(f)!)
      .map((f) => [Math.max(f.inicio_ms, s.inicio_ms), Math.min(f.fim_ms, s.fim_ms)] as [number, number])
      .filter(([a, b]) => b > a)
      .sort((a, b) => a[0] - b[0]);
    let fimAtual = -Infinity;
    for (const [a, b] of intervalos) {
      coberto += Math.max(0, b - Math.max(a, fimAtual));
      fimAtual = Math.max(fimAtual, b);
    }
    s.tempo_proprio_ms = arredondar(Math.max(0, s.duracao_ms - coberto));
    for (const f of s.filhos) {
      const filho = porId.get(f)!;
      if (filho.inicio_ms < s.inicio_ms || filho.fim_ms > s.fim_ms) {
        avisos.push(`span ${f} (${filho.servico}) escapa da janela do pai ${s.id} — relógios dessincronizados?`);
      }
    }
  }

  const inicio = Math.min(...[...porId.values()].map((s) => s.inicio_ms));
  const fim = Math.max(...[...porId.values()].map((s) => s.fim_ms));
  const duracaoTotal = arredondar(fim - inicio);

  // Caminho crítico: cadeia raiz→folha com a maior soma de tempo próprio
  // (quem realmente segura o relógio; desempate por quem termina depois).
  const peso = new Map<string, number>();
  const calcularPeso = (id: string, vistos: Set<string>): number => {
    if (peso.has(id)) return peso.get(id)!;
    if (vistos.has(id)) return 0;
    vistos.add(id);
    const s = porId.get(id)!;
    const melhorFilho = Math.max(0, ...s.filhos.map((f) => calcularPeso(f, vistos)));
    peso.set(id, s.tempo_proprio_ms + melhorFilho);
    return peso.get(id)!;
  };
  for (const raiz of raizes) calcularPeso(raiz, new Set());
  const caminho: string[] = [];
  let atual: string | undefined = raizes
    .slice()
    .sort((a, b) => (peso.get(b) ?? 0) - (peso.get(a) ?? 0) || porId.get(b)!.fim_ms - porId.get(a)!.fim_ms)[0];
  while (atual) {
    caminho.push(atual);
    atual = porId.get(atual)!.filhos
      .slice()
      .sort((a, b) => (peso.get(b) ?? 0) - (peso.get(a) ?? 0) || porId.get(b)!.fim_ms - porId.get(a)!.fim_ms)[0];
  }

  const gargalos = [...porId.values()]
    .sort((a, b) => b.tempo_proprio_ms - a.tempo_proprio_ms || a.id.localeCompare(b.id))
    .slice(0, 5)
    .map((s) => ({
      id: s.id,
      servico: s.servico,
      operacao: s.operacao,
      tempo_proprio_ms: s.tempo_proprio_ms,
      pct_do_total: duracaoTotal ? arredondar((100 * s.tempo_proprio_ms) / duracaoTotal) : 0,
    }));

  // Erro propagado: ancestrais de um span com erro ficam "afetados";
  // a origem é o erro mais profundo (onde a falha nasceu).
  const erros = [...porId.values()].filter((s) => s.erro);
  for (const e of erros) {
    let p = e.pai;
    const vistos = new Set<string>();
    while (p && !vistos.has(p)) {
      vistos.add(p);
      porId.get(p)!.afetado_por_erro = true;
      p = porId.get(p)!.pai;
    }
  }
  const origem = erros.length
    ? erros.slice().sort((a, b) => b.profundidade - a.profundidade || a.inicio_ms - b.inicio_ms)[0].id
    : null;

  const mapaServicos = new Map<string, { servico: string; spans: number; tempo_proprio_ms: number; erros: number }>();
  for (const s of porId.values()) {
    const reg = mapaServicos.get(s.servico) ?? { servico: s.servico, spans: 0, tempo_proprio_ms: 0, erros: 0 };
    reg.spans += 1;
    reg.tempo_proprio_ms = arredondar(reg.tempo_proprio_ms + s.tempo_proprio_ms);
    if (s.erro) reg.erros += 1;
    mapaServicos.set(s.servico, reg);
  }

  return {
    trace_id: String(obj.trace_id ?? "sem-id"),
    total_spans: porId.size,
    duracao_total_ms: duracaoTotal,
    servicos: [...mapaServicos.values()].sort((a, b) => b.tempo_proprio_ms - a.tempo_proprio_ms),
    spans: [...porId.values()].sort((a, b) => a.inicio_ms - b.inicio_ms || a.id.localeCompare(b.id)),
    raizes,
    orfaos,
    caminho_critico: caminho,
    gargalos,
    erros: erros.map((e) => ({ id: e.id, servico: e.servico, operacao: e.operacao })),
    origem_do_erro: origem,
    avisos,
  };
}
