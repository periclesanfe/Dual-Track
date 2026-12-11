// Os cartões da sprint ativa do GovPlan, lidos só enquanto o Kanban está aberto, a cada minuto
// (o backlog muda devagar e a leitura vai à rede). Uma leitura de cada vez (regra 4).

import { useEffect, useState } from "react";
import { lerKanbanDoGovplan } from "../../services/govplan";
import { cartoesDoGovplan } from "../../lib/govplan";
import type { UserStoryCard } from "../../types";

const INTERVALO_MS = 60_000;

export function useKanbanDoGovplan(ativo: boolean): { cartoes: UserStoryCard[]; erro: string } {
  const [cartoes, setCartoes] = useState<UserStoryCard[]>([]);
  const [erro, setErro] = useState("");

  useEffect(() => {
    if (!ativo) return;
    let montado = true;
    let lendo = false;
    async function ler() {
      if (lendo) return;
      lendo = true;
      try {
        const kanban = await lerKanbanDoGovplan();
        if (!montado) return;
        setCartoes(cartoesDoGovplan(kanban));
        setErro("");
      } catch (e) {
        // ponytail: a falha fica com os cartões da última leitura e o motivo; um aviso na tela
        // entra quando o Kanban ganhar um lugar para o estado das fontes.
        if (montado) setErro(String(e));
      } finally {
        lendo = false;
      }
    }
    void ler();
    const id = window.setInterval(() => void ler(), INTERVALO_MS);
    return () => {
      montado = false;
      window.clearInterval(id);
    };
  }, [ativo]);

  return { cartoes, erro };
}
