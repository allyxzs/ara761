import { readFileSync } from "node:fs";
import { analisarTrace } from "./trace.ts";
import { relatorioDemo, resumoTexto } from "./demo.ts";
import { graficoSVG } from "./grafico.ts";
import { servir, PORTA } from "./servidor.ts";

export const VERSAO = "1.0.0";

const USO = `ARA 761 — Observabilidade Distribuída (constelação de spans)
Traces da requisição: árvore, caminho crítico, gargalos e erro propagado.

Uso:
  ara761 demo                       trace determinístico de exemplo
  ara761 analisar <trace.json>      analisa spans em JSON
  ara761 analisar <trace.json> --json
  ara761 grafico                    carta celeste SVG da demo (stdout)
  ara761 serve                      interface web em http://127.0.0.1:${PORTA}
  ara761 --version | --help
`;

const [comando, ...resto] = process.argv.slice(2);
try {
  switch (comando) {
    case undefined:
    case "--help":
    case "-h":
      process.stdout.write(USO);
      break;
    case "--version":
    case "-v":
      console.log("ara761", VERSAO);
      break;
    case "demo":
      process.stdout.write(resumoTexto(relatorioDemo()));
      break;
    case "grafico":
      process.stdout.write(graficoSVG());
      break;
    case "serve":
      servir();
      break;
    case "analisar": {
      const arquivo = resto.find((a) => !a.startsWith("--"));
      if (!arquivo) { console.error("informe o arquivo JSON do trace"); process.exit(1); }
      const rel = analisarTrace(JSON.parse(readFileSync(arquivo, "utf8")));
      if (resto.includes("--json")) console.log(JSON.stringify(rel, null, 2));
      else process.stdout.write(resumoTexto(rel));
      break;
    }
    default:
      console.error("comando desconhecido:", comando);
      process.stdout.write(USO);
      process.exit(1);
  }
} catch (e) {
  console.error("erro:", (e as Error).message);
  process.exit(1);
}
