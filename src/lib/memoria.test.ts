// O ai-memory no inspetor do cartão: a busca tirada do título e as páginas que voltam.

import { describe, expect, it } from "vitest";
import { consultaDasLigadas, consultaDoTitulo, paginasDaMemoria } from "./memoria";

describe("a busca pelo título", () => {
  it("junta as palavras de 4 letras ou mais com OR, sem repetir", () => {
    expect(consultaDoTitulo("Mapear as fontes do TSE para 2026 (fontes)")).toBe("mapear OR fontes OR para OR 2026");
  });

  it("tira os sinais que a busca leria como operador", () => {
    expect(consultaDoTitulo('Gov+ "NEAR" -obras: contrato*')).toBe("near OR obras OR contrato");
  });

  it("título sem palavra longa dá busca vazia", () => {
    expect(consultaDoTitulo("UI do SEI")).toBe("");
  });
});

describe("a busca das ligadas", () => {
  it("põe o código como frase antes das palavras do título", () => {
    expect(consultaDasLigadas("GOV+-614", "Painel de auditoria")).toBe('"GOV+-614" OR painel OR auditoria');
  });

  it("título sem palavra longa ainda busca pelo código, e a aspa do código não abre a frase", () => {
    expect(consultaDasLigadas("UI-1", "UI do SEI")).toBe('"UI-1"');
    expect(consultaDasLigadas('A"1', "")).toBe('"A""1"');
  });
});

describe("as páginas da memória", () => {
  it("mostra o trecho como texto, sem a marca nem as entidades", () => {
    const json = JSON.stringify({ hits: [{ path: "decisions/x.md", title: "X", snippet: "…o <mark>deploy</mark> d&#39;agora &amp; depois" }] });
    expect(paginasDaMemoria(json)).toEqual([{ caminho: "decisions/x.md", titulo: "X", trecho: "…o deploy d'agora & depois" }]);
  });

  it("a página sem título usa o caminho, e a resposta sem hits é lista vazia", () => {
    expect(paginasDaMemoria(JSON.stringify({ hits: [{ path: "notes/y.md" }] }))[0].titulo).toBe("notes/y.md");
    expect(paginasDaMemoria("{}")).toEqual([]);
  });
});
