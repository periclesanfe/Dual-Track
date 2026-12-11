// A fonte "govplan": a sprint ativa do GovPlan no Kanban do projeto. A coluna sai do papel do
// status no workflow, o status sem papel conhecido vai para a Fila com o rótulo no aviso, e o
// ticket que já tem cartão por outra fonte não se repete.

import { describe, expect, it } from "vitest";
import { cartoesDoGovplan } from "./govplan";
import { cartoesDoProjeto } from "./kanbanDoProjeto";
import type { KanbanDoGovplan, StatusDoGovplan, TicketDoGovplan } from "../services/govplan";
import type { AndamentoDoGit } from "../services/andamento";

const st = (label: string, papel: Partial<StatusDoGovplan> = {}): StatusDoGovplan => ({ label, isInitial: false, isFinal: false, isRunning: false, ...papel });
const A_FAZER = st("A Fazer", { isInitial: true });
const EM_ANDAMENTO = st("Em Andamento", { isRunning: true });
const CONCLUIDO = st("Concluído", { isFinal: true });

function ticket(code: string, status: StatusDoGovplan | undefined, parcial: Partial<TicketDoGovplan> = {}): TicketDoGovplan {
  return { id: `id-${code}`, code, title: `o item ${code}`, kind: "Task", storyPoints: null, parentId: null, status, isSprintMember: true, ...parcial };
}

const kanban = (tickets: TicketDoGovplan[]): KanbanDoGovplan => ({ sprint: { name: "Sprint 12" }, tickets });
const colunas = (k: KanbanDoGovplan) => cartoesDoGovplan(k).map((c) => [c.code, c.column, c.avisoDaFonte ?? ""]);

describe("cartões do GovPlan", () => {
  it("põe cada ticket na coluna do papel do status", () => {
    const k = kanban([ticket("P-1", A_FAZER), ticket("P-2", EM_ANDAMENTO), ticket("P-3", st("Em Revisão")), ticket("P-4", CONCLUIDO)]);
    expect(colunas(k)).toEqual([
      ["P-1", "BACKLOG", ""],
      ["P-2", "CODING_GREEN", ""],
      ["P-3", "QA_REVIEW", ""],
      ["P-4", "DONE", ""],
    ]);
  });

  it("não inventa coluna para o status sem papel conhecido", () => {
    const k = kanban([ticket("P-5", st("Aguardando terceiro")), ticket("P-6", undefined)]);
    expect(colunas(k)).toEqual([
      ["P-5", "BACKLOG", '"Aguardando terceiro" no GovPlan'],
      ["P-6", "BACKLOG", "sem status no GovPlan, conferir na mão"],
    ]);
  });

  it("deixa de fora o contêiner e usa a história de cima como grupo", () => {
    const historia = ticket("P-10", A_FAZER, { kind: "Story", isSprintMember: false });
    const tarefa = ticket("P-11", EM_ANDAMENTO, { parentId: historia.id, assignees: [{ name: "Ana" }] });
    const [c] = cartoesDoGovplan(kanban([historia, tarefa]));
    expect([c.code, c.epicTitle, c.activeAgent, c.fonte]).toEqual(["P-11", "P-10 · o item P-10", "Ana", "govplan"]);
    expect(cartoesDoGovplan(kanban([historia, tarefa]))).toHaveLength(1);
  });

  it("sem sprint ativa ou sem configuração, não há cartão", () => {
    expect(cartoesDoGovplan({ sprint: null, tickets: [] })).toEqual([]);
    expect(cartoesDoGovplan(null)).toEqual([]);
  });

  it("o ticket que o git já mostra pelo mesmo código não se repete no Kanban", () => {
    const andamento: AndamentoDoGit = {
      base: "origin/main",
      branches: [],
      prs: [{ commit: "c1", numero: 7, codigo: "E1.2", titulo: "a lista", segundos_atras: 60 }],
    };
    const doGovplan = cartoesDoGovplan(kanban([ticket("E1.2", EM_ANDAMENTO), ticket("P-20", A_FAZER)]));
    const todos = cartoesDoProjeto([], [], andamento, [], null, new Date(2026, 11, 9), doGovplan);
    expect(todos.filter((c) => c.code === "E1.2").map((c) => c.fonte)).toEqual(["git"]);
    expect(todos.filter((c) => c.code === "P-20").map((c) => c.fonte)).toEqual(["govplan"]);
  });
});
