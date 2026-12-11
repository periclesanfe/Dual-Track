pub mod andamento;
pub mod avisos;
pub mod conflitos;
pub mod diary;
pub mod encerradas;
pub mod files;
pub mod formato;
pub mod git;
pub mod models;
pub mod projeto;
pub mod pty;
pub mod readonly_terminal;
pub mod rules;
pub mod sessoes;
pub mod story_map;
pub mod subagentes;
pub mod telemetry;
pub mod test_logs;
pub mod test_monitor;
pub mod transcricao;
pub mod uml;
mod govplan;
mod memoria;
mod quadro_construcao;
mod responder;
mod uml_imagens;
pub mod vigia;
pub mod workflows;
pub mod worktree;
pub mod worktree_files;

use models::{
    AndamentoDoGit, ArquivoEmComum, GuardrailCheckResult, InterviewBiasLintResult,
    LiveWorktreeSnapshot, OrbStackAndTestsSnapshot, SessaoAoVivo, SessaoEncerrada,
    TerminalCommandResponse, UmlDoProjeto, VaultFileEntry, WaveFeatureInput,
    WaveValidationResult, WorktreeEntry,
};
use std::{path::PathBuf, process::Child, sync::Mutex, time::Duration};
use tauri::{ipc::{Channel, InvokeResponseBody}, Manager, RunEvent, State};

// Todo comando que lê disco, git ou processos roda com `(async)`. Sem isso o Tauri roda o
// comando na thread principal, e a tela congelava: a fila de testes leva ~1,4 s e era
// pedida a cada 2 s, e um comando lento no terminal travava a janela inteira.

/// Roda trabalho que bloqueia (git, ps, orb, leitura de disco) numa thread própria. Um pânico
/// lá dentro volta para a tela como erro, em vez de derrubar o app.
async fn bloqueante<T: Send + 'static>(trabalho: impl FnOnce() -> T + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(trabalho)
        .await
        .map_err(|e| format!("A leitura falhou: {}", e))
}

#[tauri::command(async)]
fn validate_wave_command(features: Vec<WaveFeatureInput>, max_effort: Option<u32>) -> WaveValidationResult {
    rules::validate_wave(&features, max_effort.unwrap_or(5))
}

#[tauri::command(async)]
fn lint_interview_command(question: String) -> InterviewBiasLintResult {
    rules::lint_interview_question(&question)
}

#[tauri::command(async)]
fn check_guardrail_command(
    prompt_or_cmd: String,
    product_vision: String,
    persona_name: String,
    opportunity_title: String,
    does_not_list: Vec<String>,
    active_gherkin: String,
) -> GuardrailCheckResult {
    rules::compile_context_and_check_guardrails(
        &prompt_or_cmd,
        &product_vision,
        &persona_name,
        &opportunity_title,
        &does_not_list,
        &active_gherkin,
    )
}

#[tauri::command(async)]
fn list_worktrees_command() -> Vec<WorktreeEntry> {
    worktree::pastas_conhecidas()
}

/// O projeto aberto e os abertos por último.
#[tauri::command]
fn list_projects_command() -> projeto::Projetos {
    projeto::projetos()
}

/// Abre a janela do macOS para escolher a pasta do projeto. Sem escolha, nada muda.
#[tauri::command]
async fn open_folder_command(app: tauri::AppHandle) -> Result<Option<projeto::Projeto>, String> {
    use tauri_plugin_dialog::DialogExt;
    let escolhida = bloqueante(move || app.dialog().file().set_title("Abrir a pasta do projeto").blocking_pick_folder()).await?;
    let Some(pasta) = escolhida.and_then(|p| p.into_path().ok()) else { return Ok(None) };
    let projeto = bloqueante(move || projeto::abrir(&pasta)).await??;
    worktree::esquecer_pastas();
    Ok(Some(projeto))
}

/// Reabre um projeto da lista dos recentes.
#[tauri::command]
async fn reopen_project_command(raiz: String) -> Result<projeto::Projeto, String> {
    let projeto = bloqueante(move || projeto::reabrir(&raiz)).await??;
    worktree::esquecer_pastas();
    Ok(projeto)
}

/// Os arquivos que mais de uma worktree do repositório da pasta está mudando agora.
#[tauri::command]
async fn list_conflicts_command(repo_path: Option<String>) -> Result<Vec<ArquivoEmComum>, String> {
    bloqueante(move || {
        let pasta = worktree::resolve_repo_root(repo_path)?;
        Ok(conflitos::arquivos_em_comum(&sessoes::info_da_pasta(&pasta).1))
    })
    .await?
}

/// A UML da pasta lida, contada pelo conteúdo dos documentos de docs/ (UC03, 4e).
#[tauri::command]
async fn count_uml_docs_command(repo_path: Option<String>) -> Result<UmlDoProjeto, String> {
    bloqueante(move || Ok(uml::contar(&worktree::resolve_repo_root(repo_path)?))).await?
}

/// O andamento do projeto lido do git (UC24): os branches em trabalho e os PRs que entraram na base.
#[tauri::command]
async fn read_git_progress_command(repo_path: Option<String>) -> Result<AndamentoDoGit, String> {
    bloqueante(move || {
        let pasta = worktree::resolve_repo_root(repo_path)?;
        Ok(andamento::ler(&sessoes::info_da_pasta(&pasta).1))
    })
    .await?
}

/// As sessões do Claude Code abertas nesta máquina, em qualquer projeto.
#[tauri::command]
async fn list_sessions_command() -> Result<Vec<SessaoAoVivo>, String> {
    bloqueante(sessoes::sessoes_abertas).await
}

/// As sessões do projeto aberto que terminaram nas últimas horas, para retomar no terminal.
#[tauri::command(async)]
async fn list_closed_sessions_command() -> Result<Vec<SessaoEncerrada>, String> {
    bloqueante(encerradas::sessoes_encerradas).await
}

/// Os ajustes de aviso da tela. Não toca disco: só guarda os dois valores na memória.
#[tauri::command]
fn set_avisos_command(avisar: bool, som: bool) {
    vigia::ajustar_avisos(avisar, som);
}

#[tauri::command(async)]
fn list_vault_files_command(repo_path: Option<String>) -> Vec<VaultFileEntry> {
    worktree::resolve_repo_root(repo_path).map(|r| files::listar_docs(&r)).unwrap_or_default()
}

#[tauri::command(async)]
fn read_markdown_command(relative_path: String, repo_path: Option<String>) -> Result<String, String> {
    files::ler_markdown(&worktree::resolve_repo_root(repo_path)?, &relative_path)
}

#[tauri::command(async)]
fn write_markdown_command(relative_path: String, content: String, repo_path: Option<String>) -> Result<(), String> {
    files::escrever_markdown(&worktree::resolve_repo_root(repo_path)?, &relative_path, &content)
}

#[tauri::command]
async fn inspect_live_worktree_command(repo_path: Option<String>) -> Result<LiveWorktreeSnapshot, String> {
    bloqueante(move || worktree::resolve_repo_root(repo_path).map(|r| telemetry::foto_da_worktree(&r))).await?
}

#[tauri::command]
async fn inspect_orbstack_and_tests_command(repo_path: Option<String>) -> Result<OrbStackAndTestsSnapshot, String> {
    bloqueante(move || {
        let raiz = worktree::resolve_repo_root(repo_path)?;
        let todas = worktree::caminhos_das_worktrees(&raiz);
        Ok(test_monitor::fila_de_testes(&raiz, &todas))
    })
    .await?
}

#[tauri::command]
async fn read_worktree_file_command(
    relative_path: String,
    view_mode: Option<String>,
    repo_path: Option<String>,
) -> Result<String, String> {
    bloqueante(move || {
        worktree::resolve_repo_root(repo_path).map(|r| files::ler_para_o_visualizador(&r, &relative_path, view_mode.as_deref()))
    })
    .await?
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
async fn run_terminal_command(
    command_line: String,
    cli_engine: String,
    product_vision: String,
    persona_name: String,
    opportunity_title: String,
    does_not_list: Vec<String>,
    active_gherkin: String,
    repo_path: Option<String>,
) -> Result<TerminalCommandResponse, String> {
    bloqueante(move || {
        executar_leitura(
            command_line,
            cli_engine,
            product_vision,
            persona_name,
            opportunity_title,
            does_not_list,
            active_gherkin,
            repo_path,
        )
    })
    .await
}

#[allow(clippy::too_many_arguments)]
fn executar_leitura(
    command_line: String,
    cli_engine: String,
    product_vision: String,
    persona_name: String,
    opportunity_title: String,
    does_not_list: Vec<String>,
    active_gherkin: String,
    repo_path: Option<String>,
) -> TerminalCommandResponse {
    let raiz = worktree::resolve_repo_root(repo_path);
    let cwd = raiz.as_ref().map(|r| r.to_string_lossy().to_string()).unwrap_or_default();
    let contexto = rules::compile_context_and_check_guardrails(
        &command_line,
        &product_vision,
        &persona_name,
        &opportunity_title,
        &does_not_list,
        &active_gherkin,
    );
    let resposta = |stdout: String, stderr: String, codigo: i32| TerminalCommandResponse {
        command: command_line.clone(),
        cli_engine: cli_engine.clone(),
        cwd: cwd.clone(),
        blocked_by_guardrail: contexto.blocked,
        violated_rule: contexto.violated_rule.clone(),
        stdout,
        stderr,
        exit_code: codigo,
        compiled_context_xml: contexto.compiled_context_xml.clone(),
    };
    if let Some(regra) = &contexto.violated_rule {
        return resposta(String::new(), format!("[GUARDRAIL] O comando bate na regra \"Não faz\": \"{}\". Não executado.", regra), 126);
    }
    if let Err(motivo) = readonly_terminal::validar_comando_somente_leitura(&command_line) {
        return resposta(String::new(), format!("[SOMENTE LEITURA] {}", motivo), 126);
    }
    let raiz = match raiz {
        Ok(r) => r,
        Err(motivo) => return resposta(String::new(), motivo, 126),
    };
    let saida = readonly_terminal::executar(&raiz, &command_line, Duration::from_secs(20));
    resposta(saida.stdout, saida.stderr, saida.codigo)
}

#[tauri::command(async)]
fn pty_spawn(
    terminais: State<'_, pty::Terminais>,
    repo_path: Option<String>,
    cols: u16,
    rows: u16,
    on_data: Channel<InvokeResponseBody>,
) -> Result<u32, String> {
    let pasta = worktree::resolve_repo_root(repo_path)?;
    terminais.abrir(&pasta, cols, rows, None, move |bytes| on_data.send(InvokeResponseBody::Raw(bytes)).is_ok())
}

#[tauri::command(async)]
fn pty_write(terminais: State<'_, pty::Terminais>, id: u32, data: String) -> Result<(), String> {
    terminais.escrever(id, data.as_bytes())
}

#[tauri::command(async)]
fn pty_resize(terminais: State<'_, pty::Terminais>, id: u32, cols: u16, rows: u16) -> Result<(), String> {
    terminais.redimensionar(id, cols, rows)
}

#[tauri::command(async)]
fn pty_kill(terminais: State<'_, pty::Terminais>, id: u32) -> Result<(), String> {
    terminais.encerrar(id);
    Ok(())
}

#[tauri::command(async)]
fn pty_context_file(xml: String) -> Result<String, String> {
    pty::gravar_contexto(&xml).map(|p| p.to_string_lossy().to_string())
}

/// O servidor de voz local (VoxCPM2) que o app sobe, para ser encerrado junto com ele.
struct ServidorDeVoz(Mutex<Option<Child>>);

fn subir_servidor_de_voz() -> Option<Child> {
    if std::net::TcpStream::connect_timeout(&"127.0.0.1:5219".parse().ok()?, Duration::from_millis(300)).is_ok() {
        return None; // já tem um servidor de voz rodando; não é deste app, não é encerrado por ele
    }
    let home = std::env::var("HOME").ok()?;
    let python = PathBuf::from(&home).join(".venvs/mlx-audio/bin/python");
    // O script mora no repositório do app; o caminho vem da compilação, sem pasta fixa.
    let script = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../scripts/voxcpm_tts_server.py");
    if !python.exists() || !script.exists() {
        return None;
    }
    std::process::Command::new(python)
        .arg(script)
        .env("PATH", format!("/opt/homebrew/bin:/usr/local/bin:{}", std::env::var("PATH").unwrap_or_default()))
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
        .ok()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(pty::Terminais::default())
        .manage(ServidorDeVoz(Mutex::new(None)))
        .setup(|app| {
            if let Ok(config) = app.path().app_config_dir() {
                projeto::carregar(config.join("projetos.json"));
                formato::carregar(config.join("formatos.json"));
            }
            vigia::vigiar(app.handle().clone());
            let servidor = app.handle().clone();
            std::thread::spawn(move || {
                if let Some(filho) = subir_servidor_de_voz() {
                    if let Ok(mut guardado) = servidor.state::<ServidorDeVoz>().0.lock() {
                        *guardado = Some(filho);
                    }
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            validate_wave_command,
            lint_interview_command,
            check_guardrail_command,
            list_worktrees_command,
            list_projects_command,
            open_folder_command,
            reopen_project_command,
            list_sessions_command,
            list_closed_sessions_command,
            set_avisos_command,
            list_conflicts_command,
            read_git_progress_command,
            count_uml_docs_command,
            uml_imagens::list_uml_docs_command,
            uml_imagens::read_uml_image_command,
            quadro_construcao::read_build_board_command,
            govplan::read_govplan_kanban_command, govplan::read_govplan_children_command,
            memoria::read_memory_command,
            formato::read_pointed_format_command,
            formato::point_format_command,
            formato::forget_format_command,
            responder::answer_question_command,
            list_vault_files_command,
            read_markdown_command,
            write_markdown_command,
            inspect_live_worktree_command,
            inspect_orbstack_and_tests_command,
            read_worktree_file_command,
            run_terminal_command,
            pty_spawn,
            pty_write,
            pty_resize,
            pty_kill,
            pty_context_file
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|handle, evento| {
        if let RunEvent::Exit = evento {
            handle.state::<pty::Terminais>().encerrar_todos();
            if let Ok(mut guardado) = handle.state::<ServidorDeVoz>().0.lock() {
                if let Some(mut filho) = guardado.take() {
                    let _ = filho.kill();
                    let _ = filho.wait();
                }
            }
        }
    });
}
