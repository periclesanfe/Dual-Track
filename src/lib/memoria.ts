// O que o ai-memory da equipe sabe de um cartão (o porquê, ao lado do o quê). Duas leituras: as
// páginas marcadas com o código do cartão como tag (a ligação que alguém gravou) e as parecidas
// pelo título (só busca, que pode trazer página sem relação). A tela diz qual é qual (regra 5).

export interface PaginaDaMemoria {
  caminho: string;
  titulo: string;
  trecho: string;
}

/** A busca pelo título: as palavras de 4 letras ou mais, com OR, sem os sinais que a sintaxe de
 *  busca do ai-memory (FTS5) leria como operador. Título sem palavra assim dá busca vazia. */
export function consultaDoTitulo(titulo: string): string {
  const palavras = titulo.match(/[\p{L}\p{N}]{4,}/gu) ?? [];
  return [...new Set(palavras.map((p) => p.toLowerCase()))].slice(0, 8).join(" OR ");
}

/** A busca das ligadas: quem escolhe é a tag, e a busca só precisa casar alguma coisa da página.
 *  O código entra como frase (a página que cita o cartão casa, mesmo sem palavra do título). */
export function consultaDasLigadas(codigo: string, titulo: string): string {
  const frase = `"${codigo.replace(/"/g, '""')}"`;
  const palavras = consultaDoTitulo(titulo);
  return palavras ? `${frase} OR ${palavras}` : frase;
}

const ENTIDADES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };

/** O trecho vem com `<mark>` na palavra achada e com as entidades do HTML; a tela mostra texto. */
function texto(trecho: string): string {
  return trecho.replace(/<\/?mark>/g, "").replace(/&(amp|lt|gt|quot|#39);/g, (e) => ENTIDADES[e]).trim();
}

export function paginasDaMemoria(json: string): PaginaDaMemoria[] {
  const hits = (JSON.parse(json) as { hits?: { path: string; title?: string; snippet?: string }[] }).hits ?? [];
  return hits.map((h) => ({ caminho: h.path, titulo: h.title || h.path, trecho: texto(h.snippet ?? "") }));
}
