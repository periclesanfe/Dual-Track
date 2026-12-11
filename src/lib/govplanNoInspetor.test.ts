// O ticket do GovPlan no inspetor: a descrição como texto, os cenários escritos nela (sempre
// pendentes, porque quem diz que passa é o teste) e os filhos como as tarefas do cartão.

import { describe, expect, it } from "vitest";
import { cartoesDoGovplan, cenariosDaDescricao, tarefasDosFilhos, textoDaDescricao } from "./govplan";
import type { StatusDoGovplan, TicketDoGovplan } from "../services/govplan";

const st = (label: string, papel: Partial<StatusDoGovplan> = {}): StatusDoGovplan => ({ label, isInitial: false, isFinal: false, isRunning: false, ...papel });
const filho = (code: string, status: StatusDoGovplan): TicketDoGovplan => ({ id: `id-${code}`, code, title: `a tarefa ${code}`, kind: "Task", storyPoints: null, parentId: "id-H", status });

describe("a descrição do ticket", () => {
  it("o HTML importado do Trello vira texto, com uma linha por parágrafo", () => {
    expect(textoDaDescricao("<p>Importado &amp; revisto</p><p>segunda<br>linha</p>")).toBe("Importado & revisto\nsegunda\nlinha");
  });

  it("o Markdown fica como está, e a descrição vazia é texto vazio", () => {
    expect(textoDaDescricao("## Objetivo\n\nVer quem está online.")).toBe("## Objetivo\n\nVer quem está online.");
    expect(textoDaDescricao(null)).toBe("");
  });
});

describe("os cenários escritos no ticket", () => {
  it("lê Cenário com Dado, Quando, Então e E, num bloco gherkin ou em lista com negrito", () => {
    const texto = [
      "## Aceite",
      "```gherkin",
      "Cenário: a linha antiga vai para o arquivo",
      "  Dado uma linha de 13 meses",
      "  E uma linha de ontem",
      "  Quando a rotina roda",
      "  Então a antiga está no arquivo",
      "```",
      "- **Cenário:** rodar duas vezes",
      "- **Dado** que já arquivou",
      "- **Quando** roda de novo",
      "- **Então** nada se repete",
    ].join("\n");
    const cenarios = cenariosDaDescricao(texto);
    expect(cenarios.map((c) => [c.title, c.given, c.when, c.then, c.status])).toEqual([
      ["a linha antiga vai para o arquivo", "uma linha de 13 meses e uma linha de ontem", "a rotina roda", "a antiga está no arquivo", "PENDING"],
      ["rodar duas vezes", "que já arquivou", "roda de novo", "nada se repete", "PENDING"],
    ]);
  });

  it("descrição sem Cenário não inventa cenário, mesmo com Dado solto", () => {
    expect(cenariosDaDescricao("Dado o contexto do problema, decidimos X.")).toEqual([]);
  });

  it("o cartão do ticket já traz a descrição, o UUID, os filhos e os cenários", () => {
    const t: TicketDoGovplan = { id: "id-H", code: "P-9", title: "h", kind: "Story", storyPoints: null, parentId: null, isSprintMember: true, childCount: 8, description: "Cenário: c\nDado a\nQuando b\nEntão c" };
    const [cartao] = cartoesDoGovplan({ sprint: { name: "S" }, tickets: [t] });
    expect(cartao.govplan).toEqual({ id: "id-H", descricao: "Cenário: c\nDado a\nQuando b\nEntão c", filhos: 8 });
    expect(cartao.gherkinScenarios).toHaveLength(1);
  });
});

describe("as etiquetas do ticket", () => {
  it("vão para o aviso do cartão, junto do aviso do status", () => {
    const base: TicketDoGovplan = { id: "id-E", code: "P-7", title: "e", kind: "Story", storyPoints: null, parentId: null, isSprintMember: true };
    const [semNada, comEtiqueta, comAs2] = cartoesDoGovplan({
      sprint: { name: "S" },
      tickets: [
        { ...base, status: st("A Fazer", { isInitial: true }) },
        { ...base, status: st("A Fazer", { isInitial: true }), tags: [{ label: "Aguarda engenheiro" }] },
        { ...base, status: st("Pausado"), tags: [{ label: "Aguarda engenheiro" }] },
      ],
    });
    expect(semNada.avisoDaFonte).toBeUndefined();
    expect(comEtiqueta.avisoDaFonte).toBe("Aguarda engenheiro");
    expect(comAs2.avisoDaFonte).toBe('"Pausado" no GovPlan · Aguarda engenheiro');
  });
});

describe("os filhos do ticket como tarefas", () => {
  it("o status do GovPlan dá o estado da tarefa, e o rótulo fica no título", () => {
    const tarefas = tarefasDosFilhos([
      filho("P-1", st("Concluído", { isFinal: true })),
      filho("P-2", st("Em Andamento", { isRunning: true })),
      filho("P-3", st("A Fazer", { isInitial: true })),
      filho("P-4", st("Impedido/Cancelado")),
    ]);
    expect(tarefas.map((t) => [t.title, t.status])).toEqual([
      ["P-1 · a tarefa P-1 (Concluído)", "DONE"],
      ["P-2 · a tarefa P-2 (Em Andamento)", "IN_PROGRESS"],
      ["P-3 · a tarefa P-3 (A Fazer)", "TODO"],
      ["P-4 · a tarefa P-4 (Impedido/Cancelado)", "TODO"],
    ]);
  });
});
