// O ai-memory da equipe, pelo CLI dele, chamado pelo Rust (`memoria.rs`) na pasta do projeto.

import { invoke } from "@tauri-apps/api/core";
import { isTauriEnvironment } from "./tauriBridge";
import { paginasDaMemoria, type PaginaDaMemoria } from "../lib/memoria";

/** Fora do Tauri não há ai-memory; o erro da leitura sobe para quem chamou. */
export async function lerMemoria(pasta: string, consulta: string, tag = ""): Promise<PaginaDaMemoria[]> {
  if (!isTauriEnvironment() || !pasta) return [];
  return paginasDaMemoria(await invoke<string>("read_memory_command", { pasta, consulta, tag }));
}
