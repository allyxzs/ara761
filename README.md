# ARA 761 — Observabilidade Distribuída

![demo](assets/demo.gif)

<img src="assets/logo.svg" width="96" alt="logo ARA 761">

**Cada requisição é uma constelação: os spans são estrelas, o caminho crítico é a linha dourada e o erro, a estrela vermelha.**

O ARA 761 lê um trace em JSON (spans com `id`, `pai`, `servico`, `operacao`, `inicio_ms`, `duracao_ms` e `erro` opcional) e monta a árvore completa da requisição: **tempo próprio** de cada span (descontando os filhos, sem contar sobreposição duas vezes), **caminho crítico** (cadeia raiz→folha com maior soma de tempo próprio), **gargalos** ranqueados com % do trace, **origem do erro** e para quais ancestrais ele se propagou. Também avisa span órfão, ciclo de pais e filho fora da janela do pai (relógios dessincronizados). Só stdlib do Node, determinístico e 100% local.

![print da carta celeste](assets/print.png)

## Exemplo real (demo)

`./bin/ara761 demo` analisa `exemplo/trace.json` — um checkout fictício de 2026-12-15 com 11 spans:

```text
Trace checkout-2026-12-15-001: 11 spans · 11 serviços · 820 ms no total
Caminho crítico: gateway → pedidos → pagamento → banco-pagamentos
Gargalos (tempo próprio):
  1. banco-pagamentos · INSERT cobrancas — 380 ms (46.3% do trace)
  2. estoque · reservar-itens — 140 ms (17.1% do trace)
  3. antifraude · avaliar-risco — 90 ms (11% do trace)
Erros: 2 span(s) — origem em banco-pagamentos (INSERT cobrancas), propagado para gateway, pedidos, pagamento
Aviso: span s11 (metricas) é órfão: pai span-perdido não veio no trace
```

Ou seja: quase metade do checkout é um único `INSERT`, e é lá que o erro nasce — o resto só propaga.

![gráfico constelação do trace](assets/grafico.svg)

## Como rodar (CLI)

Requer Node 22+ (type stripping nativo; zero dependências, sem build).

```bash
./bin/ara761 demo                        # trace determinístico de exemplo
./bin/ara761 analisar exemplo/trace.json # seu trace (aceita pai ou parent_id)
./bin/ara761 analisar meu-trace.json --json
./bin/ara761 grafico > assets/grafico.svg
./bin/ara761 serve                       # carta celeste local
./bin/ara761 --version
```

## Interface web

`./bin/ara761 serve` abre a **carta celeste** em <http://127.0.0.1:7610>: os spans da demo como estrelas ligadas por linhas de constelação (brilho = tempo próprio, dourado = caminho crítico, vermelho = erro), gargalos, árvore de spans e um telescópio para colar outro trace em JSON.

API JSON (só localhost):

- `GET /api/health` → `{"ok":true,"agente":"ara761","versao":"1.0.0","porta":7610}`
- `GET /api/demo` → relatório completo da demo
- `POST /api/analisar` com `{"spans":[...]}` → relatório completo

## Testes

```bash
make test    # node --test tests/*.test.ts (núcleo, propagação, servidor)
make check   # testes + gráfico byte a byte + demo + exemplo
```

## Privacidade

Tudo roda localmente: sem rede externa, sem CDN, sem telemetria e sem pacotes de terceiros. O servidor escuta só em `127.0.0.1:7610` e os traces analisados nunca saem da sua máquina.

## Licença

MIT © 2026 allyxzs. Família ARA 7xx — Engenharia & Qualidade.
