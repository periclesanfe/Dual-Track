// Os tickets da sprint ativa do GovPlan viram cartões do Kanban com a fonte "govplan" (RN-17).
// A coluna vem do papel do status no workflow do GovPlan, e não do rótulo: inicial na Fila, em
// execução na Construção, final na Feita. O status que não é nenhum dos três (revisão, pausado,
// aguardando) fica onde o rótulo diz só quando ele fala em revisão; o resto vai para a Fila com o
// rótulo no aviso, porque a tela não inventa estado (regra 5).

import type { KanbanDoGovplan, StatusDoGovplan, TicketDoGovplan } from "../services/govplan";
import type { KanbanColumnId, UserStoryCard } from "../types";

function coluna(status: StatusDoGovplan | undefined): { column: KanbanColumnId; aviso?: string } {
  if (!status) return { column: "BACKLOG", aviso: "sem status no GovPlan, conferir na mão" };
  if (status.isFinal) return { column: "DONE" };
  if (status.isRunning) return { column: "CODING_GREEN" };
  if (status.isInitial) return { column: "BACKLOG" };
  if (/revis/i.test(status.label)) return { column: "QA_REVIEW" };
  return { column: "BACKLOG", aviso: `"${status.label}" no GovPlan` };
}

function cartao(t: TicketDoGovplan, pais: Map<string, TicketDoGovplan>, sprint: string): UserStoryCard {
  const { column, aviso } = coluna(t.status);
  const pai = t.parentId ? pais.get(t.parentId) : undefined;
  return {
    id: `govplan-${t.code}`,
    code: t.code,
    cardCode: t.code,
    title: t.title,
    waveNumber: 0,
    epicTitle: pai ? `${pai.code} · ${pai.title}` : sprint,
    storyPoints: t.storyPoints ?? 0,
    column,
    activeAgent: (t.assignees ?? []).map((a) => a.name).join(", "),
    fonte: "govplan",
    avisoDaFonte: aviso,
    origem: sprint,
    worktreePath: "",
    branchName: "",
    asA: "",
    iWant: "",
    soThat: "",
    originEvidence: "",
    opportunityTitle: "",
    gherkinScenarios: [],
    tasks: [],
    files: [],
    schemaImpact: [],
    screens: [],
    comments: [],
  };
}

/** As folhas da sprint ativa, cada uma com a história ou o épico de cima como título do grupo. */
export function cartoesDoGovplan(kanban: KanbanDoGovplan | null): UserStoryCard[] {
  if (!kanban?.sprint) return [];
  const pais = new Map(kanban.tickets.map((t) => [t.id, t]));
  return kanban.tickets.filter((t) => t.isSprintMember !== false).map((t) => cartao(t, pais, kanban.sprint!.name));
}
