// Os tickets da sprint ativa do GovPlan viram cartões do Kanban com a fonte "govplan" (RN-17).
// A coluna vem do papel do status no workflow do GovPlan, e não do rótulo: inicial na Fila, em
// execução na Construção, final na Feita. O status que não é nenhum dos três (revisão, pausado,
// aguardando) fica onde o rótulo diz só quando ele fala em revisão; o resto vai para a Fila com o
// rótulo no aviso, porque a tela não inventa estado (regra 5).

import type { KanbanDoGovplan, StatusDoGovplan, TicketDoGovplan } from "../services/govplan";
import type { GherkinScenario, KanbanColumnId, TechnicalTask, UserStoryCard } from "../types";

function coluna(status: StatusDoGovplan | undefined): { column: KanbanColumnId; aviso?: string } {
  if (!status) return { column: "BACKLOG", aviso: "sem status no GovPlan, conferir na mão" };
  if (status.isFinal) return { column: "DONE" };
  if (status.isRunning) return { column: "CODING_GREEN" };
  if (status.isInitial) return { column: "BACKLOG" };
  if (/revis/i.test(status.label)) return { column: "QA_REVIEW" };
  return { column: "BACKLOG", aviso: `"${status.label}" no GovPlan` };
}

function cartao(t: TicketDoGovplan, pais: Map<string, TicketDoGovplan>, sprint: string): UserStoryCard {
  const { column, aviso: doStatus } = coluna(t.status);
  // As etiquetas do GovPlan vão para o aviso do cartão: é ali que se vê, sem abrir o ticket, que
  // ele está parado esperando alguém de fora.
  const aviso = [doStatus, ...(t.tags ?? []).map((e) => e.label)].filter(Boolean).join(" · ") || undefined;
  const pai = t.parentId ? pais.get(t.parentId) : undefined;
  const descricao = textoDaDescricao(t.description);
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
    govplan: { id: t.id, descricao, filhos: t.childCount ?? 0 },
    worktreePath: "",
    branchName: "",
    asA: "",
    iWant: "",
    soThat: "",
    originEvidence: "",
    opportunityTitle: "",
    gherkinScenarios: cenariosDaDescricao(descricao),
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

const ENTIDADES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };

/** A descrição como texto: o Markdown fica como está, e o HTML dos importados do Trello perde as
 *  tags, com quebra de linha no fim de cada parágrafo, item e `<br>`. */
export function textoDaDescricao(descricao: string | null | undefined): string {
  return (descricao ?? "")
    .replace(/<br\s*\/?>|<\/(p|li|h\d|div)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (e) => ENTIDADES[e])
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const PASSO: Record<string, "given" | "when" | "then"> = { Dado: "given", Dados: "given", Quando: "when", "Então": "then", Entao: "then" };

/** Os cenários escritos no ticket (`Cenário:` e as linhas Dado, Quando, Então e E embaixo), como
 *  o mapa de histórias lê. Ficam pendentes: quem diz que um cenário passa é o teste (regra 5). */
export function cenariosDaDescricao(texto: string): GherkinScenario[] {
  const cenarios: GherkinScenario[] = [];
  let passo: "given" | "when" | "then" = "given";
  for (const linha of texto.split("\n").map((l) => l.trim().replace(/^[-*]\s+/, "").replace(/\*\*/g, ""))) {
    const nome = linha.match(/^(?:Esquema do )?Cen[aá]rio:\s*(.*)$/);
    if (nome) {
      cenarios.push({ id: `govplan-${cenarios.length + 1}`, title: nome[1], given: "", when: "", then: "", status: "PENDING", reason: "Escrito no ticket do GovPlan; o estado vem dos testes." });
      continue;
    }
    const atual = cenarios.at(-1);
    const [palavra, ...resto] = linha.split(" ");
    if (!atual || !resto.length) continue;
    if (PASSO[palavra]) passo = PASSO[palavra];
    else if (palavra !== "E" && palavra !== "Mas") continue;
    atual[passo] = `${atual[passo]}${atual[passo] ? " e " : ""}${resto.join(" ")}`;
  }
  return cenarios;
}

/** Os filhos do ticket como tarefas do cartão, com o rótulo do status do GovPlan no título: o
 *  final conta como feito, o em execução como em andamento, e o resto como a fazer. */
export function tarefasDosFilhos(filhos: TicketDoGovplan[]): TechnicalTask[] {
  return filhos.map((f) => ({
    id: f.id,
    title: `${f.code} · ${f.title}${f.status ? ` (${f.status.label})` : ""}`,
    layer: f.kind,
    status: f.status?.isFinal ? "DONE" : f.status?.isRunning ? "IN_PROGRESS" : "TODO",
    assignedAgent: (f.assignees ?? []).map((a) => a.name).join(", "),
    targetFile: "",
  }));
}
