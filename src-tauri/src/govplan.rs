//! O backlog do GovPlan no Kanban (fonte "govplan"): a sprint ativa de um projeto do GovPlan, lida
//! pela API dele (`GET /tickets/kanban?projectId=`), só lendo. O endereço, a chave e o projeto vêm
//! do ambiente (`GOVPLAN_BASE_URL`, `GOVPLAN_API_KEY`, `GOVPLAN_PROJECT_ID`), nunca do código
//! (regra 9). Sem eles, não há fonte e o Kanban fica com as outras.
//!
//! O HTTP sai pelo `curl` do sistema, sem dependência nova, e a chave entra pelo stdin (`-H @-`),
//! para não aparecer na lista de processos.
// ponytail: um projeto por máquina, pelo ambiente; o projeto por repositório entra com o
// formato apontado (formato.rs) quando houver mais de um repositório acompanhado.

use std::io::Write;
use std::process::{Command, Stdio};

/// O endereço da leitura, ou o motivo de não ler. Só https e projeto em forma de UUID: os dois
/// vêm do ambiente e vão para a linha de comando do curl.
pub(crate) fn endereco(base: &str, projeto: &str) -> Result<String, String> {
    let base = base.trim().trim_end_matches('/');
    if !base.starts_with("https://") || base.contains(char::is_whitespace) {
        return Err("GOVPLAN_BASE_URL precisa ser um endereço https.".into());
    }
    let uuid = projeto.len() == 36
        && projeto.char_indices().all(|(i, c)| if [8, 13, 18, 23].contains(&i) { c == '-' } else { c.is_ascii_hexdigit() });
    if !uuid {
        return Err("GOVPLAN_PROJECT_ID precisa ser o UUID do projeto no GovPlan.".into());
    }
    Ok(format!("{base}/tickets/kanban?projectId={projeto}"))
}

fn ambiente(nome: &str) -> Option<String> {
    std::env::var(nome).ok().filter(|v| !v.trim().is_empty())
}

/// O JSON do Kanban do GovPlan (`{ sprint, tickets }`), como a API devolve; `None` sem a
/// configuração no ambiente. O erro diz o motivo, sem a chave.
#[tauri::command(async)]
pub fn read_govplan_kanban_command() -> Result<Option<String>, String> {
    let (Some(base), Some(chave), Some(projeto)) =
        (ambiente("GOVPLAN_BASE_URL"), ambiente("GOVPLAN_API_KEY"), ambiente("GOVPLAN_PROJECT_ID"))
    else {
        return Ok(None);
    };
    let url = endereco(&base, &projeto)?;
    let mut filho = Command::new("curl")
        .args(["-sS", "--fail-with-body", "-m", "15", "-H", "@-", &url])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Não deu para chamar o curl: {e}"))?;
    if let Some(mut entrada) = filho.stdin.take() {
        entrada
            .write_all(format!("X-API-Key: {}\n", chave.trim()).as_bytes())
            .map_err(|e| format!("Não deu para passar a chave ao curl: {e}"))?;
    }
    let saida = filho.wait_with_output().map_err(|e| format!("O curl não terminou: {e}"))?;
    if !saida.status.success() {
        let erro = String::from_utf8_lossy(&saida.stderr);
        return Err(format!("O GovPlan não respondeu: {}", erro.trim()));
    }
    String::from_utf8(saida.stdout).map(Some).map_err(|_| "O GovPlan devolveu texto que não é UTF-8.".into())
}

#[cfg(test)]
mod tests {
    use super::endereco;

    const PROJETO: &str = "00000000-1111-2222-3333-444444444444";

    #[test]
    fn monta_o_endereco_do_kanban() {
        assert_eq!(
            endereco("https://plan.exemplo.gov/api/", PROJETO).unwrap(),
            format!("https://plan.exemplo.gov/api/tickets/kanban?projectId={PROJETO}")
        );
    }

    #[test]
    fn recusa_http_e_projeto_que_nao_e_uuid() {
        assert!(endereco("http://plan.exemplo.gov/api", PROJETO).is_err());
        assert!(endereco("https://plan.exemplo.gov/api", "GOV+").is_err());
        assert!(endereco("https://plan.exemplo.gov/api", "00000000-1111-2222-3333-44444444444&x=1").is_err());
    }
}
