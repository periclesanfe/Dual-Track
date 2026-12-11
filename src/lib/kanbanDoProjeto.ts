// O Kanban do projeto, e não de uma pasta. No desenvolvimento contínuo cada onda tem uma
// história e roda numa worktree própria, e o quadro de uma pasta só mostrava um cartão. Aqui
// entram as histórias da onda de cada worktree do repositório (pelo diário), as tarefas do
// quadro de construção, o andamento do git e a fila do mapa.

import type { LiveWorktreeSnapshot } from "../services/tauriBridge";
import type { AndamentoDoGit } from "../services/andamento";
import type { QuadroDeConstrucao } from "../services/quadro";
import { cartoesDoGit, numeroDoPr } from "./andamentoDoGit";
import { avisarDiscordancia, diariosFechados } from "./fonteDoEstado";
import { cartoesDoQuadro, juntarAoQuadro } from "./quadroDeConstrucao";
import type { UserStoryCard } from "../types";
import { COLUNAS_DO_KANBAN, cartoesDaFoto } from "./telemetria";
import { acharSecao, limpo, semAcento, tabelas } from "./requisitos/markdown";
import { revisaoDoMapa } from "./requisitos/quadro";

export interface OndaDaFila {
  numero: number;
  titulo: string;
  quando: string;
  cartoes: { codigo: string; titulo: string }[];
}

const QUANDO_NA_FILA = ["agora", "em seguida"];

/** O estado da onda na tabela que diz que ela já saiu. */
const ONDA_FEITA = /^(feita|no ar|na main)|#\d+/;

/**
 * As ondas da tabela de "## As ondas" (`| Onda | Cartões | ... | Estado |`) que ainda não
 * saíram, com o título de cada cartão tirado da revisão das funcionalidades.
 */
function filaDaTabela(mapa: string): OndaDaFila[] {
  const doc = { arquivo: "", texto: mapa };
  const secao = acharSecao(doc, /^(as )?ondas$/);
  const tabela = secao && tabelas(secao.corpo).find((t) => t[0].some((h) => semAcento(h) === "cartoes"));
  if (!tabela) return [];
  const [cab, ...linhas] = tabela;
  const [cO, cC, cE] = [/^onda/, /^cartoes$/, /^estado/].map((p) => cab.findIndex((h) => p.test(semAcento(h))));
  const revisao = revisaoDoMapa(doc);
  return linhas.flatMap((l) => {
    const onda = /^(\d+)\s*(?:·\s*)?(.*)$/.exec(limpo(l[cO] ?? ""));
    const estado = cE >= 0 ? limpo(l[cE] ?? "") : "";
    if (!onda || ONDA_FEITA.test(semAcento(estado))) return [];
    const cartoes = limpo(l[cC] ?? "")
      .split(/,\s*/)
      .filter((c) => /^C\d+$/.test(c))
      .map((codigo) => ({ codigo, titulo: revisao.get(codigo)?.titulo || codigo }));
    return [{ numero: Number(onda[1]), titulo: onda[2], quando: estado || "na fila", cartoes }];
  });
}

/**
 * As ondas do mapa que vêm agora ou em seguida, a de agora primeiro e depois pelo número. O
 * item é o da seção "As ondas por tema": `- **Onda <n> · <título>** (<quando>): Cxx <título>; ...`.
 * O mapa sem essa seção usa a tabela das ondas.
 */
export function filaDoMapa(mapa: string): OndaDaFila[] {
  const ondas: OndaDaFila[] = [];
  for (const linha of mapa.split("\n")) {
    const item = /^- \*\*Onda (\d+) · (.+?)\*\* \(([^)]+)\):\s*(.+)$/.exec(linha.trim());
    if (!item || !QUANDO_NA_FILA.includes(item[3])) continue;
    const cartoes = item[4]
      .split(";")
      .map((parte) => /^(C\d+)\s+(.+)$/.exec(parte.trim()))
      .filter((c): c is RegExpExecArray => c !== null)
      .map((c) => ({ codigo: c[1], titulo: c[2].trim() }));
    ondas.push({ numero: Number(item[1]), titulo: item[2], quando: item[3], cartoes });
  }
  if (!ondas.length) return filaDaTabela(mapa);
  return ondas.sort((a, b) => QUANDO_NA_FILA.indexOf(a.quando) - QUANDO_NA_FILA.indexOf(b.quando) || a.numero - b.numero);
}

const ordem = (c: UserStoryCard) => COLUNAS_DO_KANBAN.findIndex((col) => col.id === c.column);

function cartaoDaFila(onda: OndaDaFila, cartao: { codigo: string; titulo: string }): UserStoryCard {
  return {
    id: `fila-${cartao.codigo}`,
    code: cartao.codigo,
    cardCode: cartao.codigo,
    title: cartao.titulo,
    waveNumber: onda.numero,
    epicTitle: `Onda ${onda.numero} · ${onda.titulo}`,
    storyPoints: 0,
    column: "BACKLOG",
    activeAgent: onda.quando,
    fonte: "mapa",
    worktreePath: "",
    branchName: "",
    asA: "",
    iWant: "",
    soThat: "",
    originEvidence: "",
    opportunityTitle: "",
    gherkinScenarios: [],
    tasks: [],
    files: [],
    schemaImpact: [],
    screens: [],
    comments: [],
  };
}

/** As histórias de todas as worktrees (a mesma em duas fica na mais adiantada), as tarefas do
 *  quadro de construção (UC26), com o branch e o PR delas, os outros branches e PRs do git (UC24),
 *  os tickets da sprint ativa do GovPlan e, na Fila, os cartões do mapa que ainda não viraram
 *  história nem branch. */
export function cartoesDoProjeto(
  fotos: LiveWorktreeSnapshot[],
  fila: OndaDaFila[],
  andamento: AndamentoDoGit | null = null,
  pastasComDiario: string[] = [],
  quadro: QuadroDeConstrucao | null = null,
  agora: Date = new Date(),
  doGovplan: UserStoryCard[] = [],
): UserStoryCard[] {
  const historias = new Map<string, UserStoryCard>();
  for (const foto of fotos) {
    for (const cartao of cartoesDaFoto(foto) ?? []) {
      const antes = historias.get(cartao.code);
      if (!antes || ordem(cartao) > ordem(antes)) historias.set(cartao.code, cartao);
    }
  }
  // As pastas com diário vêm também da lista das worktrees: a foto de uma delas pode não ter
  // chegado ainda, e o branch dela não pode aparecer como cartão do git nesse meio tempo.
  // A onda fechada deixa o git mostrar o que veio depois dela na mesma worktree (H15.2).
  const fechados = diariosFechados(fotos);
  const comDiario = new Set([...pastasComDiario, ...fotos.filter((f) => f.wave_id).map((f) => f.worktree_path)]);
  const prsDosDiarios = new Set(fotos.map((f) => numeroDoPr(f.pr_url ?? "")).filter((n): n is number => n !== null));
  const doGit = cartoesDoGit(andamento, comDiario, prsDosDiarios, fechados);
  const doDiario = avisarDiscordancia([...historias.values()], fotos, andamento);
  const { cartoes: doQuadro, resto } = juntarAoQuadro(cartoesDoQuadro(quadro, agora), doGit);
  const vistos = new Set([...doDiario, ...doQuadro, ...resto].map((c) => c.cardCode).filter(Boolean));
  // Os tickets do GovPlan que já têm cartão por outra fonte (o mesmo código) não se repetem. O
  // cartão do git só guarda em `cardCode` código de cartão do mapa (Cxx), então vale o `code`.
  const codigos = new Set([...doDiario, ...doQuadro, ...resto].map((c) => c.code));
  const govplan = doGovplan.filter((c) => !codigos.has(c.code) && !vistos.has(c.cardCode));
  govplan.forEach((c) => vistos.add(c.cardCode));
  const naFila: UserStoryCard[] = [];
  for (const onda of fila) {
    for (const cartao of onda.cartoes) {
      if (vistos.has(cartao.codigo)) continue;
      vistos.add(cartao.codigo);
      naFila.push(cartaoDaFila(onda, cartao));
    }
  }
  return [...doDiario, ...doQuadro, ...resto, ...govplan, ...naFila];
}
