// O Kanban do GovPlan (a sprint ativa de um projeto), lido pelo Rust (`govplan.rs`). Só se lê.
// Sem a configuração no ambiente, ou fora do Tauri, não há fonte e o Kanban fica com as outras.

import { invoke } from "@tauri-apps/api/core";
import { isTauriEnvironment } from "./tauriBridge";

/** O status como o GovPlan devolve: o rótulo e o papel dele no workflow do projeto. */
export interface StatusDoGovplan {
  label: string;
  isInitial: boolean;
  isFinal: boolean;
  isRunning: boolean;
}

/** Só os campos do ticket que o Kanban usa. */
export interface TicketDoGovplan {
  code: string;
  title: string;
  kind: string;
  storyPoints: number | null;
  parentId: string | null;
  id: string;
  status?: StatusDoGovplan;
  assignees?: { name: string }[];
  /** true: folha da sprint; false: história ou épico trazido só como contêiner. */
  isSprintMember?: boolean;
  /** Markdown ou, nos importados do Trello, HTML. */
  description?: string | null;
  childCount?: number;
  /** As etiquetas do ticket (ex.: "Aguarda engenheiro"), que o cartão mostra no aviso. */
  tags?: { label: string }[];
}

export interface KanbanDoGovplan {
  sprint: { name: string } | null;
  tickets: TicketDoGovplan[];
}

/** `null` sem configuração ou fora do Tauri; o erro da leitura sobe para quem chamou. */
export async function lerKanbanDoGovplan(): Promise<KanbanDoGovplan | null> {
  if (!isTauriEnvironment()) return null;
  const texto = await invoke<string | null>("read_govplan_kanban_command");
  return texto ? (JSON.parse(texto) as KanbanDoGovplan) : null;
}

/** Os filhos diretos de um ticket, pelo UUID; `null` sem configuração ou fora do Tauri. */
export async function lerFilhosDoGovplan(ticket: string): Promise<TicketDoGovplan[] | null> {
  if (!isTauriEnvironment()) return null;
  const texto = await invoke<string | null>("read_govplan_children_command", { ticket });
  return texto ? (JSON.parse(texto) as TicketDoGovplan[]) : null;
}
