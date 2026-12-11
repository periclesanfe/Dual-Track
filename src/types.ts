export type AppMode = "terminal" | "requisitos" | "ondas" | "kanban";
export type CliEngine = "claude" | "codex" | "agy" | "gemini";
export type KanbanColumnId =
  | "BACKLOG"
  | "TDD_RED"
  | "CODING_GREEN"
  | "QA_REVIEW"
  | "HUMAN_APPROVAL"
  | "DONE";

export interface GherkinScenario {
  id: string;
  title: string;
  given: string;
  when: string;
  then: string;
  /** MANUAL: o cenário não tem teste automático e depende de conferência na mão. */
  status: "PASSED" | "FAILED" | "PENDING" | "MANUAL";
  durationMs?: number;
  reason?: string;
  tests?: string[];
}

export interface TechnicalTask {
  id: string;
  title: string;
  layer: string;
  status: "DONE" | "IN_PROGRESS" | "TODO";
  assignedAgent: string;
  targetFile: string;
}

export interface FileDiffItem {
  path: string;
  status: "A" | "M" | "D" | "??";
  linesAdded: number;
  linesRemoved: number;
  diffSnippet: string[];
}

export interface AgentCommentItem {
  id: string;
  timestamp: string;
  author: string;
  isHuman?: boolean;
  message: string;
}

export interface ScreenPreviewOption {
  id: string;
  title: string;
  subtitle: string;
  url?: string;
}

export interface UserStoryCard {
  id: string;
  code: string;
  cardCode: string;
  title: string;
  waveNumber: number;
  epicTitle: string;
  storyPoints: number;
  column: KanbanColumnId;
  activeAgent: string;
  worktreePath: string;
  branchName: string;
  asA: string;
  iWant: string;
  soThat: string;
  originEvidence: string;
  opportunityTitle: string;
  gherkinScenarios: GherkinScenario[];
  tasks: TechnicalTask[];
  files: FileDiffItem[];
  schemaImpact: string[];
  screens: ScreenPreviewOption[];
  comments: AgentCommentItem[];
  /** De onde veio o estado do cartão no Kanban do projeto (RN-17). */
  fonte?: FonteDoEstado;
  /** O aviso do cartão: outra fonte que discorda do estado, ou a tarefa do quadro sem nota há 3 h. */
  avisoDaFonte?: string;
  /** A última nota da tarefa do quadro de construção, com a data e a hora. */
  nota?: string;
  /** O arquivo de onde veio o estado, como o Markdown do quadro de construção. */
  origem?: string;
  /** O ticket do GovPlan de onde o cartão veio: o UUID (para ler os filhos), a descrição em
   *  texto e quantos filhos ele tem, inclusive os de fora da sprint. */
  govplan?: { id: string; descricao: string; filhos: number };
  /** O que espera o dono nesta tarefa: as perguntas abertas e os achados da supervisão (H16.2). */
  esperando?: string;
}

export type FonteDoEstado = "diário" | "quadro" | "git" | "mapa" | "govplan";

export interface TerminalLogEntry {
  id: string;
  command: string;
  engine: CliEngine;
  outputLines: string[];
  blockedByGuardrail?: boolean;
  violatedRule?: string;
  timestamp: string;
}
