// O diagnóstico com as fontes de fora do repositório: o GovPlan cobre o mapa de histórias e o
// ai-memory cobre o produto. O que elas cobrem sai do pedido ao Claude, e só o mapa, que o Kanban
// lê de lá, fica pronto.

import { describe, expect, it } from "vitest";
import { diagnosticar, pedidoDoDiagnostico, rotuloDoPedido, type EntradaDoDiagnostico } from "./diagnostico";

const SEM_DOCUMENTOS: EntradaDoDiagnostico = { nome: "app", worktrees: 2, branch: "main", temClaudeMd: true, produto: null, mapa: null };
const GOVPLAN = { sprint: "Sprint 12", tickets: 159 };
const estados = (e: EntradaDoDiagnostico) => Object.fromEntries(diagnosticar(e).map((i) => [i.id, i.estado]));
const pedem = (e: EntradaDoDiagnostico) => [...new Set(diagnosticar(e).flatMap((i) => (i.estado === "falta" ? i.pede : [])))].sort();

describe("o diagnóstico com o GovPlan e o ai-memory", () => {
  it("sem as fontes, o mapa e o produto faltam e vão para o pedido", () => {
    expect(pedem(SEM_DOCUMENTOS)).toEqual(["mapa", "produto"]);
    expect(rotuloDoPedido(diagnosticar(SEM_DOCUMENTOS))).toBe("Montar o que falta com o Claude");
  });

  it("com o GovPlan, o mapa fica pronto pela sprint e só o produto vai para o pedido", () => {
    const e = { ...SEM_DOCUMENTOS, fontes: { govplan: GOVPLAN } };
    const mapa = diagnosticar(e).find((i) => i.id === "mapa");
    expect([mapa?.estado, mapa?.detalhe, mapa?.aponta]).toEqual(["pronto", "no GovPlan: a sprint Sprint 12, com 159 itens no Kanban", undefined]);
    expect(pedem(e)).toEqual(["produto"]);
    expect(estados(e)["frame-07"]).toBe("noutro formato");
    expect(diagnosticar(e).find((i) => i.id === "frame-06")?.pede).toEqual(["produto"]);
    expect(estados(e).cenarios).toBe("noutro formato");
  });

  it("com o GovPlan e o ai-memory, nada vai para o pedido e o produto fica noutro formato, nunca pronto", () => {
    const e = { ...SEM_DOCUMENTOS, fontes: { govplan: GOVPLAN, memoria: true } };
    expect(pedem(e)).toEqual([]);
    expect(estados(e).produto).toBe("noutro formato");
    expect(diagnosticar(e).filter((i) => i.id.startsWith("frame-")).every((i) => i.estado === "noutro formato")).toBe(true);
    expect(rotuloDoPedido(diagnosticar(e))).toBe("Pedir ao Claude para conferir");
    expect(pedidoDoDiagnostico("app", diagnosticar(e))).not.toContain("docs/mapa-de-historias.md com");
  });

  it("o frame diz de onde vem o que o cobre", () => {
    const e = { ...SEM_DOCUMENTOS, fontes: { govplan: GOVPLAN, memoria: true } };
    const cenarios = diagnosticar(e).find((i) => i.id === "cenarios");
    expect(cenarios?.detalhe).toBe("O backlog está no GovPlan; o painel ainda não monta este item a partir de lá.");
  });
});
