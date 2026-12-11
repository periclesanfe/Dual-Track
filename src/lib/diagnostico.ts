// O diagnóstico do projeto aberto: o que ele já tem para ser acompanhado (git, CLAUDE.md, o
// documento de produto, o mapa de histórias com os oito frames do quadro, os cenários, o
// andamento e a UML) e o que falta. Ele diz o que reconheceu e de onde: o documento que existe
// noutro formato não é falta, o que o painel reconhece mas ainda não mostra aparece reconhecido,
// e o que ainda não foi lido aparece como desconhecido (H15.4). O que falta de verdade vira o
// pedido que a pessoa manda ao Claude no terminal.

import { montarQuadro, type Doc, type Frame } from "./requisitos/quadro";
import type { AndamentoDoGit } from "../services/andamento";
import type { UmlDoProjeto } from "../services/uml";
import type { QuadroDeConstrucao } from "../services/quadro";
import type { FormatoApontado } from "../services/formato";
import { itemDoQuadroDeConstrucao, mapaComOApontado } from "./formatoApontado";
import { comFontesExternas, type FontesExternas } from "./fontesExternas";

export interface EntradaDoDiagnostico {
  nome: string;
  /** Quantas worktrees o git listou; zero quando a pasta não está no git. */
  worktrees: number;
  branch: string;
  /** null enquanto não foi lido. */
  temClaudeMd: boolean | null;
  produto: Doc | null;
  mapa: Doc | null;
  /** O docs/discovery.md, com a CSD e as falas no formato atual do método (RN-24). */
  discovery?: Doc | null;
  /** false enquanto o produto e o mapa não foram lidos. */
  lido?: boolean;
  /** As ondas dos diários das worktrees. */
  ondas?: string[];
  /** null ou ausente enquanto não foi lido. */
  andamento?: AndamentoDoGit | null;
  uml?: UmlDoProjeto | null;
  /** O quadro de construção; null sem quadro, ausente enquanto não foi lido (H16.3). */
  quadro?: QuadroDeConstrucao | null;
  /** O mapa e o quadro apontados na tela (UC28). */
  apontado?: FormatoApontado | null;
  /** O GovPlan e o ai-memory, que cobrem o mapa e o produto de fora do repositório. */
  fontes?: FontesExternas;
}

/** Reconhecido: o painel achou, mas ainda não mostra (os cenários em lista e a UML); nunca pronto. */
export type EstadoDoItem = "pronto" | "falta" | "noutro formato" | "reconhecido" | "desconhecido";
type Documento = "produto" | "mapa" | "claude";

export interface ItemDoDiagnostico {
  id: string;
  rotulo: string;
  estado: EstadoDoItem;
  detalhe: string;
  /** Os documentos que o pedido manda escrever para este item deixar de faltar. */
  pede: Documento[];
  /** O documento que existe noutro formato, que o pedido manda não reescrever. */
  arquivo?: string;
  /** O que a pessoa pode apontar na tela neste item (UC28), e o que já apontou. */
  aponta?: "mapa" | "quadro";
  apontado?: string;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const documentoDe = (esperado: string): Documento => (esperado.includes("mapa") ? "mapa" : "produto");

/** O frame é falta quando um documento dele não existe, ou quando falta uma seção num documento
 *  em que o painel reconhece outras, ou quando a seção está lá sem nada que o quadro leia (RN-24);
 *  noutro formato quando o que falta está só em documentos em que o painel não reconhece nenhuma
 *  seção. */
function itemDoFrame(f: Frame, reconhecidos: Set<string>): ItemDoDiagnostico {
  const base = { id: `frame-${f.id}`, rotulo: f.titulo };
  const faltam = f.pecas.filter((p) => !p.escrita);
  if (!faltam.length) return { ...base, estado: "pronto", detalhe: f.fonte, pede: [] };
  const semDoc = faltam.filter((p) => !p.arquivo);
  if (semDoc.length) {
    const esperados = [...new Set(semDoc.map((p) => p.esperado))];
    return { ...base, estado: "falta", detalhe: esperados.map((e) => `Falta o documento ${e}.`).join(" "), pede: esperados.map(documentoDe) };
  }
  const noMetodo = faltam.filter((p) => p.arquivo && reconhecidos.has(p.arquivo));
  if (noMetodo.length) {
    return {
      ...base,
      estado: "falta",
      detalhe: noMetodo.map((p) => (p.onde ? `${p.onde[0].toUpperCase()}${p.onde.slice(1)} em ${p.arquivo} está vazia ou noutro formato.` : `Falta a seção ${p.nome} em ${p.arquivo}.`)).join(" "),
      pede: [...new Set(noMetodo.map((p) => documentoDe(p.esperado)))],
    };
  }
  const outros = [...new Set(faltam.map((p) => p.arquivo))].join(" e ");
  return { ...base, estado: "noutro formato", detalhe: `${outros} noutro formato: o painel ainda não acha as seções que procura.`, pede: [] };
}

function itemDoDocumento(id: string, rotulo: string, doc: Doc | null, reconhecidos: Set<string>, falta: string, pede: Documento): ItemDoDiagnostico {
  if (!doc) return { id, rotulo, estado: "falta", detalhe: falta, pede: [pede] };
  if (reconhecidos.has(doc.arquivo)) return { id, rotulo, estado: "pronto", detalhe: doc.arquivo, pede: [] };
  return { id, rotulo, estado: "noutro formato", detalhe: `${doc.arquivo}, noutro formato`, pede: [], arquivo: doc.arquivo };
}

/** O andamento pelo diário das ondas e pelo git (UC24). O agente não escreve andamento: o que
 *  falta aqui fica fora do pedido. */
function itemDoAndamento(ondas: string[], andamento: AndamentoDoGit | null | undefined): ItemDoDiagnostico {
  const base = { id: "andamento", rotulo: "Andamento", pede: [] };
  const partes: string[] = [];
  if (ondas.length) partes.push(`pelo diário ${ondas.length === 1 ? "da onda" : "das ondas"} ${ondas.join(", ")}`);
  if (andamento?.base) {
    const emTrabalho = andamento.branches.filter((b) => (b.commits_fora_da_base > 0 && !b.na_base) || b.arquivos_sem_commit > 0).length;
    const nome = andamento.base.replace(/^origin\//, "");
    const git = [
      emTrabalho ? plural(emTrabalho, "branch em trabalho", "branches em trabalho") : "",
      andamento.prs.length ? `${plural(andamento.prs.length, "PR", "PRs")} na ${nome}` : "",
    ].filter(Boolean);
    if (git.length) partes.push(`pelo git: ${git.join(", ")}`);
  }
  if (partes.length) return { ...base, estado: "pronto", detalhe: partes.join(" e ") };
  if (andamento === null || andamento === undefined) return { ...base, estado: "desconhecido", detalhe: "O git ainda não foi lido." };
  return {
    ...base,
    estado: "falta",
    detalhe: andamento.base
      ? "Sem diário de onda, sem branch em trabalho e sem PR na base nos últimos 14 dias."
      : "Sem diário de onda, e o painel não acha a main nem a master no git.",
  };
}

function itemDaUml(uml: UmlDoProjeto | null | undefined): ItemDoDiagnostico {
  const base = { id: "uml", rotulo: "UML", pede: [] };
  if (!uml) return { ...base, estado: "desconhecido", detalhe: "Os documentos de docs/ ainda não foram lidos." };
  if (!uml.documentos) return { ...base, estado: "falta", detalhe: "Nenhum diagrama Mermaid nem ficha de caso de uso em docs/." };
  const onde = uml.pastas.length ? ` em ${uml.pastas.join(", ")}` : "";
  const quantos = `${uml.cortada ? "pelo menos " : ""}${plural(uml.documentos, "documento", "documentos")}${onde}`;
  // A aba UML mostra a imagem que o projeto gerou (UC25); o diagrama sem imagem o painel ainda não desenha (C55).
  if (!uml.sem_imagem) return { ...base, estado: "pronto", detalhe: quantos };
  const semImagem = plural(uml.sem_imagem, "diagrama sem imagem", "diagramas sem imagem");
  return { ...base, estado: "reconhecido", detalhe: `${quantos}; ${semImagem}, que o painel ainda não desenha` };
}

function itemDosCenarios(mapa: Doc | null, reconhecidos: Set<string>): ItemDoDiagnostico {
  const base = { id: "cenarios", rotulo: "Cenários das histórias", pede: [] as Documento[] };
  const blocos = (mapa?.texto.match(/^```gherkin/gm) ?? []).length;
  const lista = (mapa?.texto.match(/^\s*[-*]\s+\*\*Dado\b/gim) ?? []).length;
  const emLista = lista ? `${plural(lista, "cenário", "cenários")} em lista; o painel ainda não os mostra nas histórias` : "";
  if (blocos) {
    const emBloco = `${plural(blocos, "bloco", "blocos")} de cenários no mapa`;
    return { ...base, estado: "pronto", detalhe: [emBloco, emLista].filter(Boolean).join("; ") };
  }
  if (lista) return { ...base, estado: "reconhecido", detalhe: emLista };
  if (mapa && !reconhecidos.has(mapa.arquivo)) {
    return { ...base, estado: "noutro formato", detalhe: `${mapa.arquivo} noutro formato: o painel ainda não acha cenários nele.` };
  }
  return { ...base, estado: "falta", detalhe: "Nenhuma história com cenários Dado, Quando, Então ainda.", pede: ["mapa"] };
}

const desconhecido = (id: string, rotulo: string, detalhe: string): ItemDoDiagnostico => ({ id, rotulo, estado: "desconhecido", detalhe, pede: [] });

/** Os itens que leem o produto e o mapa, ou desconhecidos enquanto eles não foram lidos. */
function itensDosDocumentos(e: EntradaDoDiagnostico): ItemDoDiagnostico[] {
  const quadro = montarQuadro(e.produto, e.mapa, e.discovery ?? null);
  const naoLido = "Os documentos ainda não foram lidos.";
  if (e.lido === false) {
    return [
      desconhecido("produto", "Documento do produto", naoLido),
      desconhecido("mapa", "Mapa de histórias", naoLido),
      ...quadro.map((f) => desconhecido(`frame-${f.id}`, f.titulo, naoLido)),
      desconhecido("cenarios", "Cenários das histórias", naoLido),
    ];
  }
  const reconhecidos = new Set(quadro.flatMap((f) => f.pecas.filter((p) => p.achou && p.arquivo).map((p) => p.arquivo as string)));
  return [
    itemDoDocumento("produto", "Documento do produto", e.produto, reconhecidos, "Falta o docs/produto.md, com a visão, para quem e a matriz CSD.", "produto"),
    itemDoDocumento("mapa", "Mapa de histórias", e.mapa, reconhecidos, "Falta o docs/mapa-de-historias.md, com os cartões, as ondas e o story map.", "mapa"),
    ...quadro.map((f) => itemDoFrame(f, reconhecidos)),
    itemDosCenarios(e.mapa, reconhecidos),
  ];
}

function itemDoClaudeMd(tem: boolean | null): ItemDoDiagnostico {
  const base = { id: "claude", rotulo: "CLAUDE.md na raiz" };
  if (tem === null) return desconhecido(base.id, base.rotulo, "O CLAUDE.md ainda não foi lido.");
  if (tem) return { ...base, estado: "pronto", detalhe: "Como trabalhar no repositório, o que o agente lê primeiro", pede: [] };
  return { ...base, estado: "falta", detalhe: "Falta o CLAUDE.md com os comandos e as regras do repositório.", pede: ["claude"] };
}

/** Na ordem da UC03 (passo 4): o git, o CLAUDE.md, o produto, o mapa, o andamento, o quadro de
 *  construção, quando há um, a UML, os frames e os cenários. */
export function diagnosticar(e: EntradaDoDiagnostico): ItemDoDiagnostico[] {
  const [produto, mapa, ...doQuadro] = itensDosDocumentos(e);
  return comFontesExternas([
    {
      id: "git",
      rotulo: "Repositório git",
      estado: e.worktrees > 0 ? "pronto" : "falta",
      detalhe:
        e.worktrees > 0
          ? `${e.worktrees === 1 ? "1 worktree" : `${e.worktrees} worktrees`}${e.branch ? `, na branch ${e.branch}` : ""}`
          : "A pasta não está no git. O Kanban, as branches e as sessões dependem dele.",
      pede: [],
    },
    itemDoClaudeMd(e.temClaudeMd),
    produto,
    mapaComOApontado(mapa, e.apontado),
    itemDoAndamento(e.ondas ?? [], e.andamento),
    ...[itemDoQuadroDeConstrucao(e.quadro, e.apontado)].filter((i): i is ItemDoDiagnostico => i !== null),
    itemDaUml(e.uml),
    ...doQuadro,
  ], e.fontes ?? {});
}

/** O que o pedido manda escrever: a falta que um documento resolve. O git, o andamento e a UML o
 *  agente não escreve por este pedido, e o botão usa a mesma conta. */
const faltaNoPedido = (i: ItemDoDiagnostico) => i.estado === "falta" && i.pede.length > 0;

export const rotuloDoPedido = (itens: ItemDoDiagnostico[]) =>
  itens.some(faltaNoPedido) ? "Montar o que falta com o Claude" : "Pedir ao Claude para conferir";

/** O pedido só sai depois de lidos o CLAUDE.md, o produto e o mapa: antes, tudo pareceria faltar. */
export const podePedir = (e: EntradaDoDiagnostico) => e.lido !== false && e.temClaudeMd !== null;

/** O pedido para o Claude montar o que falta, lendo o projeto antes de escrever. */
export function pedidoDoDiagnostico(nome: string, itens: ItemDoDiagnostico[]): string {
  // O que está noutro formato fica como está: o pedido não manda reescrever documento que existe.
  const comFalta = itens.filter(faltaNoPedido);
  const faltas = comFalta.map((i) => `- ${i.rotulo}: ${i.detalhe}`);
  const noutroFormato = itens.filter((i) => i.estado === "noutro formato" && i.arquivo).map((i) => i.arquivo);
  const pede = new Set(comFalta.flatMap((i) => i.pede));
  const formatos = [
    pede.has("produto") ? FORMATO_DO_PRODUTO : "",
    pede.has("mapa") ? FORMATO_DO_MAPA : "",
    pede.has("claude") ? "   - CLAUDE.md na raiz, curto, com os comandos de teste e build e as regras do repositório." : "",
  ].filter(Boolean);
  return `Quero acompanhar o projeto ${nome} no Dual-Track. Faça o diagnóstico e monte o acompanhamento dele.

1. Leia o projeto antes de escrever: o README, o código, os testes, o histórico do git (git log) e o que já existe em docs/. Diga em poucas linhas o que o produto é, em que pé está e o que você deduziu sem confirmação.
2. Siga a engenharia de software e de requisitos: o problema e para quem, a matriz CSD, as oportunidades, as premissas, a visão, o é, não é, faz, não faz, os cartões com esforço e valor, as ondas, o story map, as histórias com cenários Gherkin e as métricas.
3. Escreva só documentos, nunca código, e não reescreva documento que já existe noutro formato${noutroFormato.length ? ` (${noutroFormato.join(", ")})` : ""}.${formatos.length ? ` O formato que o Dual-Track lê:\n${formatos.join("\n")}` : ""}
4. O que o código já faz entra como cartões de ondas entregues, com o estado feito. O que falta vira as próximas ondas.
5. O valor de negócio ($) e o valor para quem usa (♥) são meus: proponha, marque como proposta e me pergunte antes de fechar. O que você deduzir do código e eu não confirmei fica marcado como hipótese, nunca como certeza.
${faltas.length ? `\nO que o diagnóstico do Dual-Track achou faltando:\n${faltas.join("\n")}\n` : "\nO diagnóstico não achou nada faltando. Confira se os documentos batem com o código e diga o que mudou.\n"}
Comece pela leitura e me mostre o plano antes de escrever os arquivos.`;
}

const FORMATO_DO_PRODUTO =
  '   - docs/produto.md com as seções ## Visão, ## Para quem, ## Matriz CSD (tabelas | | Certeza | Fonte |, | | Suposição | Fonte |, | | Dúvida | Fonte |), ## Árvore de oportunidades (tabela | | Oportunidade | ... |), ## Premissas (| | Premissa | Tipo | Importância | Evidência |), ## É, não é, faz, não faz e ## Métricas. As falas do dono, quando houver, como - **F1** "a fala".';

const FORMATO_DO_MAPA =
  '   - docs/mapa-de-historias.md com ## A revisão das funcionalidades (| Cartão | Atividade | O que é | Origem | E | $ | ♥ | Confiança | Onda |, cartões C01 em diante, esforço E a EEE, valor $ a $$$ e ♥ a ♥♥♥, confiança verde, amarela ou vermelha), ## As ondas (| Onda | Cartões | E | $ | ♥ | Confiança | Estado |), ## O story map (| | atividade 1 | atividade 2 | ... |, uma linha **Tarefas** e uma linha **Onda N** por onda, com os cartões como "C01 nome curto" separados por " · ") e as histórias da próxima onda como ### H<onda>.<n> · título (Cxx) · trilha leve ou crítica, com os cenários num bloco gherkin.';
