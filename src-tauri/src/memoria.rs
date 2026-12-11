//! O que o ai-memory da equipe sabe de um cartão: as decisões, as regras e as notas gravadas pelas
//! sessões, lidas pelo CLI do ai-memory (`ai-memory call memory_query`), só lendo. O CLI roda na
//! pasta do projeto, e é dela que ele tira o escopo (o `.ai-memory.toml` mais perto ou o remoto do
//! git). O binário vem de `AI_MEMORY_BIN`, do PATH ou de `~/.local/bin`, onde o instalador o põe.

use std::path::{Path, PathBuf};
use std::process::Command;

fn binario() -> PathBuf {
    if let Some(b) = std::env::var_os("AI_MEMORY_BIN").filter(|b| !b.is_empty()) {
        return PathBuf::from(b);
    }
    let no_path = std::env::var_os("PATH")
        .map(|p| std::env::split_paths(&p).map(|d| d.join("ai-memory")).find(|b| b.is_file()))
        .flatten();
    no_path
        .or_else(|| std::env::var_os("HOME").map(|h| Path::new(&h).join(".local/bin/ai-memory")))
        .unwrap_or_else(|| PathBuf::from("ai-memory"))
}

/// Os argumentos do `memory_query`: a busca e, se vier, a tag exata que liga a página ao cartão.
pub(crate) fn argumentos(consulta: &str, tag: &str, limite: u8) -> String {
    let mut args = serde_json::json!({ "query": consulta, "limit": limite });
    if !tag.trim().is_empty() {
        args["tag"] = serde_json::Value::String(tag.trim().to_string());
    }
    args.to_string()
}

/// O JSON do `memory_query` (`{ "hits": [...] }`). O CLI escreve o erro do servidor na saída, sem
/// JSON, e ele sobe como erro.
#[tauri::command(async)]
pub fn read_memory_command(pasta: String, consulta: String, tag: String) -> Result<String, String> {
    if consulta.trim().is_empty() {
        return Ok(r#"{"hits":[]}"#.into());
    }
    let saida = Command::new(binario())
        .args(["call", "memory_query", &argumentos(&consulta, &tag, 5)])
        .current_dir(&pasta)
        .output()
        .map_err(|e| format!("Não deu para chamar o ai-memory: {e}"))?;
    let texto = String::from_utf8_lossy(&saida.stdout).trim().to_string();
    if !saida.status.success() || !texto.starts_with('{') {
        return Err(format!("O ai-memory não respondeu: {}", texto.lines().next().unwrap_or("sem saída")));
    }
    Ok(texto)
}

#[cfg(test)]
mod tests {
    use super::argumentos;

    #[test]
    fn a_tag_so_entra_quando_vem() {
        assert_eq!(argumentos("obras OR contrato", "", 5), r#"{"limit":5,"query":"obras OR contrato"}"#);
        assert_eq!(
            argumentos("obras", " P-12 ", 5),
            r#"{"limit":5,"query":"obras","tag":"P-12"}"#
        );
    }

    #[test]
    fn as_aspas_da_busca_nao_quebram_o_json() {
        let v: serde_json::Value = serde_json::from_str(&argumentos("a \"frase\" exata", "", 3)).unwrap();
        assert_eq!(v["query"], "a \"frase\" exata");
    }
}
