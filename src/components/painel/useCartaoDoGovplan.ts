// O cartão do GovPlan aberto no inspetor ganha as tarefas: os filhos do ticket, lidos na hora em
// que ele é aberto (o Kanban da sprint não os traz quando são de outra sprint). Os outros
// cartões passam como vieram.

import { useEffect, useState } from "react";
import { tarefasDosFilhos } from "../../lib/govplan";
import { lerFilhosDoGovplan } from "../../services/govplan";
import type { TechnicalTask, UserStoryCard } from "../../types";

interface Filhos {
  id: string;
  tarefas: TechnicalTask[];
  erro: string;
}

export function useCartaoDoGovplan(cartao: UserStoryCard | undefined) {
  const id = cartao?.govplan?.filhos ? cartao.govplan.id : "";
  const [filhos, setFilhos] = useState<Filhos | null>(null);

  useEffect(() => {
    if (!id) return;
    let montado = true;
    lerFilhosDoGovplan(id)
      .then((lista) => montado && setFilhos({ id, tarefas: tarefasDosFilhos(lista ?? []), erro: "" }))
      .catch((e) => montado && setFilhos({ id, tarefas: [], erro: String(e) }));
    return () => {
      montado = false;
    };
  }, [id]);

  const lidos = filhos?.id === id ? filhos : null;
  return {
    cartao: cartao && lidos ? { ...cartao, tasks: lidos.tarefas } : cartao,
    lendo: Boolean(id) && !lidos,
    erro: lidos?.erro ?? "",
  };
}
