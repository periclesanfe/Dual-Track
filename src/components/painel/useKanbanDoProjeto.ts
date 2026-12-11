// Os cartões do Kanban do projeto, lidos só enquanto o Kanban está aberto: a foto de cada
// worktree do mesmo repositório que tem onda (a da pasta lida já vem da leitura de 2 s; as
// outras são relidas a cada 5 s, uma leitura de cada vez), o andamento do git (UC24), o quadro
// de construção (UC26) e a fila do mapa da pasta lida.

import { useEffect, useMemo, useState } from "react";
import { inspectLiveWorktree, type LiveWorktreeSnapshot, type WorktreeEntry } from "../../services/tauriBridge";
import { cartoesDoProjeto, filaDoMapa } from "../../lib/kanbanDoProjeto";
import { useDocumentosDoProjeto } from "../requisitos/useDocumentosDoProjeto";
import { useAndamentoDoGit } from "./useAndamentoDoGit";
import { useQuadroDeConstrucao } from "./useQuadroDeConstrucao";
import { useKanbanDoGovplan } from "./useKanbanDoGovplan";

export function useKanbanDoProjeto(
  ativo: boolean,
  worktrees: WorktreeEntry[],
  repoPath: string | null,
  liveSnapshot: LiveWorktreeSnapshot | null
) {
  const aqui = worktrees.find((w) => w.path === repoPath);
  const chave = worktrees
    .filter((w) => w.path !== repoPath && w.wave_id && (!aqui || w.repo_name === aqui.repo_name))
    .map((w) => w.path)
    .join("\n");
  const [fotos, setFotos] = useState<LiveWorktreeSnapshot[]>([]);

  useEffect(() => {
    if (!ativo) return;
    const pastas = chave ? chave.split("\n") : [];
    let montado = true;
    let lendo = false;
    async function ler() {
      if (lendo) return;
      lendo = true;
      try {
        const lidas = await Promise.all(pastas.map((p) => inspectLiveWorktree(p)));
        if (montado) setFotos(lidas.filter((f): f is LiveWorktreeSnapshot => f !== null));
      } finally {
        lendo = false;
      }
    }
    void ler();
    const id = window.setInterval(() => void ler(), 5000);
    return () => {
      montado = false;
      window.clearInterval(id);
    };
  }, [ativo, chave]);

  const andamento = useAndamentoDoGit(ativo, repoPath);
  const { quadro, lidoEm } = useQuadroDeConstrucao(ativo, repoPath);
  const { mapa } = useDocumentosDoProjeto(repoPath, 5000, ativo);
  const fila = useMemo(() => filaDoMapa(mapa?.texto ?? ""), [mapa]);
  const govplan = useKanbanDoGovplan(ativo);
  return useMemo(
    () =>
      cartoesDoProjeto(
        [...(liveSnapshot ? [liveSnapshot] : []), ...fotos],
        fila,
        andamento,
        worktrees.filter((w) => w.wave_id).map((w) => w.path),
        quadro,
        lidoEm,
        govplan.cartoes,
      ),
    [liveSnapshot, fotos, fila, andamento, worktrees, quadro, lidoEm, govplan.cartoes]
  );
}
