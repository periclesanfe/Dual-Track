// O inspetor da história escolhida: os quatro passos do workflow, as tarefas com os arquivos
// que as cumprem, os cenários com o estado que o diário registrou e os commits.

import { useState } from "react";
import { MemoriaDoCartao } from "./MemoriaDoCartao";
import { useCartaoDoGovplan } from "./useCartaoDoGovplan";
import { CheckCircle2, Clock } from "lucide-react";
import type { LiveWorktreeSnapshot } from "../../services/tauriBridge";
import type { UserStoryCard } from "../../types";
import { getFileDotStyle } from "../../lib/arquivos";

const HISTORIA_VAZIA: UserStoryCard = {
  id: "vazia",
  code: "-",
  cardCode: "",
  title: "Nenhuma história desta worktree para inspecionar.",
  waveNumber: 0,
  epicTitle: "",
  storyPoints: 0,
  column: "BACKLOG",
  activeAgent: "",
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

/** Os quatro passos do workflow de cada história, com o que o agente faz em cada um. */
const PASSOS = [
  { suffix: "-1-teste", label: "1. Teste", faz: "o agente transforma os cenários em testes, que falham antes do código" },
  { suffix: "-2-construcao", label: "2. Código", faz: "o agente escreve o mínimo que faz os testes passarem, tarefa por tarefa" },
  { suffix: "-3-revisao", label: "3. Revisão", faz: "um revisor que não viu a construção confere o diff" },
  { suffix: "-4-conserto", label: "4. Conserto", faz: "o agente conserta o que a revisão achou" },
];

interface Props {
  selectedStory: UserStoryCard | undefined;
  completedStepsList: string[];
  liveSnapshot: LiveWorktreeSnapshot | null;
  inspectedFilePath: string;
  handleOpenFile: (caminho: string) => void;
}

export function InspetorDaHistoria({
  selectedStory,
  completedStepsList,
  liveSnapshot,
  inspectedFilePath,
  handleOpenFile,
}: Props) {
  const idDaHistoria = selectedStory?.code.split(" ")[0];
  const selectedStoryTelemetry = liveSnapshot?.stories_telemetry?.find((t) => t.story_id === idDaHistoria) ?? null;
  const [inspectorSection, setInspectorSection] = useState<"tasks" | "gherkin" | "commits" | "memoria" | "ticket">("tasks");
  const doGovplan = useCartaoDoGovplan(selectedStory);
  const historiaDoInspetor = doGovplan.cartao ?? HISTORIA_VAZIA;
  const ticket = historiaDoInspetor.govplan;
  // A aba Ticket só existe no cartão do GovPlan; trocando para outro cartão, volta às tarefas.
  if (inspectorSection === "ticket" && !ticket) setInspectorSection("tasks");
  const passoAgora = PASSOS.find((p) => liveSnapshot?.active_workflow_step === `${selectedStoryTelemetry?.story_id}${p.suffix}`);
  const naFila = historiaDoInspetor.id.startsWith("fila-");
  const vazio =
    inspectorSection === "tasks" && !historiaDoInspetor.tasks.length
      ? ticket
        ? doGovplan.lendo
          ? "Lendo os filhos do ticket no GovPlan…"
          : doGovplan.erro || "O ticket não tem filhos no GovPlan."
        : naFila
        ? "Este cartão ainda está na fila do mapa. Ele vira história, com tarefas e cenários, quando a onda dele for a próxima."
        : "O mapa não lista tarefas desta história. Elas são as linhas - [ ] embaixo do título dela no mapa de histórias."
      : inspectorSection === "gherkin" && !historiaDoInspetor.gherkinScenarios.length
        ? ticket
          ? "O ticket não tem cenários. Eles são as linhas Cenário:, Dado, Quando e Então na descrição dele."
          : naFila
          ? "Os cenários deste cartão são escritos quando a onda dele for a próxima."
          : "O mapa não tem cenários desta história (Dado, Quando, Então embaixo do título dela)."
        : "";
  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      <div className="p-3 border-b border-borda bg-painel">
        <div className="text-xs font-medium text-zinc-100 leading-snug mb-2.5">
          {historiaDoInspetor.title}
        </div>

        {/* Stepper dos 4 passos TDD da história */}
        {selectedStoryTelemetry && (
          <div className="grid grid-cols-4 gap-1">
            {PASSOS.map((step) => {
              const fullStep = `${selectedStoryTelemetry.story_id}${step.suffix}`;
              const isDone =
                completedStepsList.includes(fullStep);
              const isRunning =
                liveSnapshot?.active_workflow_step === fullStep;
              return (
                <div
                  key={step.suffix}
                  title={`${step.label}: ${step.faz}`}
                  className={`px-1.5 py-1 rounded text-center font-mono text-[10px] border ${
                    isDone
                      ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/25"
                      : isRunning
                      ? "bg-amber-500/15 text-amber-300 border-amber-500/40 animate-pulse"
                      : "bg-elevado text-zinc-500 border-borda"
                  }`}
                >
                  {isDone ? "✓ " : isRunning ? "● " : ""}
                  {step.label}
                </div>
              );
            })}
          </div>
        )}
        {passoAgora && (
          <p className="mt-2 text-[11px] text-amber-200/80 leading-snug">
            Agora no passo {passoAgora.label.toLowerCase()}: {passoAgora.faz}.
          </p>
        )}

        <div className="flex items-center gap-1 mt-2.5">
          {[
            {
              id: "tasks",
              label: `Tarefas (${historiaDoInspetor.tasks.length})`,
            },
            {
              id: "gherkin",
              label: `Cenários (${historiaDoInspetor.gherkinScenarios.length})`,
            },
            {
              id: "commits",
              label: `Commits (${
                liveSnapshot?.recent_commits.length || 0
              })`,
            },
            { id: "memoria", label: "Memória" },
            ...(ticket ? [{ id: "ticket", label: "Ticket" }] : []),
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                setInspectorSection(
                  tab.id as typeof inspectorSection
                )
              }
              className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer transition ${
                inspectorSection === tab.id
                  ? "bg-indigo-600 text-white"
                  : "text-zinc-400 hover:text-zinc-200 hover:bg-elevado"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {vazio && <p className="text-[11px] text-zinc-500 leading-relaxed">{vazio}</p>}
        {inspectorSection === "ticket" && ticket && (
          <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap break-words">
            {ticket.descricao || "O ticket não tem descrição no GovPlan."}
          </p>
        )}
        {inspectorSection === "memoria" && selectedStory && (
          <MemoriaDoCartao pasta={liveSnapshot?.worktree_path ?? ""} codigo={selectedStory.code} titulo={selectedStory.title} />
        )}
        {inspectorSection === "tasks" &&
          historiaDoInspetor.tasks.map((t, idx) => {
            const isDone = t.status === "DONE";
            const isRunning = t.status === "IN_PROGRESS";
            const liveTask =
              selectedStoryTelemetry?.tasks[idx] || null;
            const matchedFiles = liveTask?.matched_files || [];

            return (
              <div
                key={t.id}
                className={`p-2.5 rounded-md border ${
                  isRunning
                    ? "bg-elevado border-amber-500/40"
                    : "bg-painel border-borda"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    {isDone ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    ) : isRunning ? (
                      <Clock className="w-3.5 h-3.5 text-amber-400 animate-spin shrink-0 mt-0.5" />
                    ) : (
                      <span className="w-3.5 h-3.5 rounded-full border border-zinc-600 shrink-0 mt-0.5" />
                    )}
                    <span className="text-xs text-zinc-200 leading-snug">
                      {t.title.split("`").map((parte, n) =>
                        n % 2 ? (
                          <code key={n} className="font-mono text-[11px] text-indigo-300">
                            {parte}
                          </code>
                        ) : (
                          parte
                        )
                      )}
                    </span>
                  </div>
                </div>

                {matchedFiles.length > 0 && (
                  <div className="mt-2 pl-5 flex flex-wrap gap-1">
                    {matchedFiles.map((mf) => {
                      const active =
                        inspectedFilePath === mf.path;
                      const dot = getFileDotStyle(
                        mf.status_code,
                        mf.is_dirty
                      );
                      return (
                        <button
                          key={mf.path}
                          type="button"
                          onClick={() => handleOpenFile(mf.path)}
                          className={`px-2 py-0.5 rounded font-mono text-[10px] flex items-center gap-1.5 border cursor-pointer transition ${
                            active
                              ? "bg-indigo-600 text-white border-indigo-400"
                              : "bg-elevado hover:bg-ativo text-zinc-300 border-borda-forte"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${dot.dotClass}`}
                          />
                          <span>{mf.file_name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

        {inspectorSection === "gherkin" &&
          historiaDoInspetor.gherkinScenarios.map((sc, i) => (
            <div
              key={sc.id}
              className="p-2.5 rounded-md bg-painel border border-borda text-xs space-y-1 font-mono"
            >
              <div className="flex items-center justify-between text-[10px] font-sans mb-1">
                <span className="text-zinc-400 font-semibold">
                  {sc.title || `Cenário ${i + 1}`}
                </span>
                <span
                  className={
                    sc.status === "PASSED"
                      ? "text-emerald-400"
                      : sc.status === "FAILED"
                        ? "text-rose-400"
                        : sc.status === "MANUAL"
                          ? "text-sky-400"
                          : "text-amber-400"
                  }
                  title={
                    sc.status === "MANUAL"
                      ? "Sem teste automático: conferir no aparelho ou de ouvido"
                      : undefined
                  }
                >
                  {sc.status === "PASSED"
                    ? "✓ Passa"
                    : sc.status === "FAILED"
                      ? "✗ Falhando"
                      : sc.status === "MANUAL"
                        ? "✋ Conferir na mão"
                        : "● Pendente"}
                </span>
              </div>
              <p className="text-zinc-300">
                <span className="text-indigo-400">Dado </span>
                {sc.given}
              </p>
              {sc.when && (
                <p className="text-zinc-300">
                  <span className="text-amber-400">Quando </span>
                  {sc.when}
                </p>
              )}
              {sc.then && (
                <p className="text-zinc-300">
                  <span className="text-emerald-400">Então </span>
                  {sc.then}
                </p>
              )}
              {sc.reason && (
                <p className="text-[10px] font-sans text-zinc-500 leading-snug pt-1 border-t border-borda">
                  {sc.reason}
                </p>
              )}
            </div>
          ))}

        {inspectorSection === "commits" &&
          (liveSnapshot?.recent_commits || []).map((commitLine) => {
            const spaceIdx = commitLine.indexOf(" ");
            const hash =
              spaceIdx > 0
                ? commitLine.slice(0, spaceIdx)
                : commitLine.slice(0, 7);
            const subject =
              spaceIdx > 0
                ? commitLine.slice(spaceIdx + 1)
                : commitLine;
            return (
              <button
                key={commitLine}
                type="button"
                onClick={() => handleOpenFile(`commit:${hash}`)}
                className="w-full text-left p-2.5 rounded-md bg-painel hover:bg-elevado border border-borda transition cursor-pointer"
              >
                <div className="flex items-center justify-between text-[11px] font-mono mb-0.5">
                  <span className="text-emerald-400 font-semibold">
                    {hash}
                  </span>
                  <span className="text-zinc-500">
                    ver diff →
                  </span>
                </div>
                <div className="text-xs text-zinc-300 truncate">
                  {subject}
                </div>
              </button>
            );
          })}
      </div>
    </div>
  );
}
