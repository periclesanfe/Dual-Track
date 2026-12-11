// O GovPlan e o ai-memory para o diagnóstico, lidos uma vez quando ele abre. A fonte que não está
// configurada ou não responde fica ausente, e o diagnóstico mostra o projeto só pelos arquivos.

import { useEffect, useState } from "react";
import { lerKanbanDoGovplan } from "../../services/govplan";
import { lerMemoria } from "../../services/memoria";
import type { FontesExternas } from "../../lib/fontesExternas";

export function useFontesExternas(repoPath: string | null): FontesExternas {
  const [fontes, setFontes] = useState<FontesExternas>({});
  useEffect(() => {
    setFontes({});
    let montado = true;
    const govplan = lerKanbanDoGovplan()
      .then((k) => (k?.sprint ? { sprint: k.sprint.name, tickets: k.tickets.filter((t) => t.isSprintMember !== false).length } : undefined))
      .catch(() => undefined);
    // Qualquer resposta do ai-memory para o escopo da pasta serve; o erro (projeto desconhecido,
    // CLI ausente) deixa a fonte de fora.
    const memoria = lerMemoria(repoPath ?? "", "decisão OR decidido OR regra")
      .then(() => Boolean(repoPath))
      .catch(() => false);
    void Promise.all([govplan, memoria]).then(([g, m]) => montado && setFontes({ ...(g ? { govplan: g } : {}), ...(m ? { memoria: true } : {}) }));
    return () => {
      montado = false;
    };
  }, [repoPath]);
  return fontes;
}
