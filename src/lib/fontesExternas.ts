// As fontes de fora do repositório no diagnóstico: o backlog no GovPlan faz as vezes do mapa de
// histórias, e o ai-memory da equipe, do documento do produto (o porquê das decisões). O que elas
// cobrem deixa de faltar e sai do pedido ao Claude, para ele não escrever um backlog ou um
// produto em Markdown paralelos aos da equipe. O mapa coberto fica pronto, porque o Kanban lê os
// tickets de lá; o resto fica noutro formato, porque o painel ainda não monta os frames a partir
// delas (regra 5: o que o painel não mostra nunca é pronto).

import type { ItemDoDiagnostico } from "./diagnostico";

export interface FontesExternas {
  /** A sprint ativa no GovPlan; ausente sem configuração ou enquanto não foi lida. */
  govplan?: { sprint: string; tickets: number };
  /** O ai-memory respondeu para o escopo deste projeto; ausente quando não respondeu. */
  memoria?: boolean;
}

type Documento = ItemDoDiagnostico["pede"][number];

export function comFontesExternas(itens: ItemDoDiagnostico[], f: FontesExternas): ItemDoDiagnostico[] {
  const cobertos = new Set<Documento>([...(f.govplan ? (["mapa"] as const) : []), ...(f.memoria ? (["produto"] as const) : [])]);
  if (!cobertos.size) return itens;
  const ONDE: Partial<Record<Documento, string>> = { mapa: "o backlog está no GovPlan", produto: "o porquê está no ai-memory" };
  return itens.map((i) => {
    if (i.id === "mapa" && f.govplan && i.estado !== "pronto") {
      const { sprint, tickets } = f.govplan;
      return { id: i.id, rotulo: i.rotulo, estado: "pronto", detalhe: `no GovPlan: a sprint ${sprint}, com ${tickets} itens no Kanban`, pede: [] };
    }
    if (i.id === "produto" && f.memoria && i.estado === "falta") {
      return { ...i, estado: "noutro formato", detalhe: "No ai-memory da equipe: as decisões de cada cartão aparecem na aba Memória.", pede: [] };
    }
    if (i.estado !== "falta" || !i.pede.some((d) => cobertos.has(d))) return i;
    const pede = i.pede.filter((d) => !cobertos.has(d));
    if (pede.length) return { ...i, pede };
    const onde = i.pede.map((d) => ONDE[d]).join(" e ");
    return { ...i, estado: "noutro formato", detalhe: `${onde[0].toUpperCase()}${onde.slice(1)}; o painel ainda não monta este item a partir de lá.`, pede };
  });
}
