// A aba Memória do inspetor: o que o ai-memory da equipe tem sobre o cartão. Primeiro as páginas
// ligadas a ele (marcadas com o código do cartão como tag), depois as parecidas pelo título, com
// o aviso de que são só busca. Lido quando a aba abre, sem polling.

import { useEffect, useState } from "react";
import { consultaDasLigadas, consultaDoTitulo, type PaginaDaMemoria } from "../../lib/memoria";
import { lerMemoria } from "../../services/memoria";

interface Props {
  pasta: string;
  codigo: string;
  titulo: string;
}

interface Leitura {
  ligadas: PaginaDaMemoria[];
  parecidas: PaginaDaMemoria[];
  erro: string;
}

function Lista({ paginas }: { paginas: PaginaDaMemoria[] }) {
  return (
    <>
      {paginas.map((p) => (
        <div key={p.caminho} className="p-2.5 rounded-md border bg-painel border-borda">
          <div className="text-xs text-zinc-200 leading-snug">{p.titulo}</div>
          <div className="font-mono text-[10px] text-zinc-500 mt-0.5">{p.caminho}</div>
          {p.trecho && <p className="text-[11px] text-zinc-400 leading-snug mt-1">{p.trecho}</p>}
        </div>
      ))}
    </>
  );
}

export function MemoriaDoCartao({ pasta, codigo, titulo }: Props) {
  const [leitura, setLeitura] = useState<Leitura | null>(null);

  useEffect(() => {
    let montado = true;
    setLeitura(null);
    const consulta = consultaDoTitulo(titulo);
    Promise.all([lerMemoria(pasta, consultaDasLigadas(codigo, titulo), codigo), consulta ? lerMemoria(pasta, consulta) : []])
      .then(([ligadas, todas]) => {
        const vistas = new Set(ligadas.map((p) => p.caminho));
        if (montado) setLeitura({ ligadas, parecidas: todas.filter((p) => !vistas.has(p.caminho)).slice(0, 3), erro: "" });
      })
      .catch((e) => montado && setLeitura({ ligadas: [], parecidas: [], erro: String(e) }));
    return () => {
      montado = false;
    };
  }, [pasta, codigo, titulo]);

  if (!pasta) return <p className="text-[11px] text-zinc-500">Sem pasta lida, o ai-memory não sabe de que projeto ler.</p>;
  if (!leitura) return <p className="text-[11px] text-zinc-500">Lendo o ai-memory…</p>;
  if (leitura.erro) return <p className="text-[11px] text-amber-300 leading-snug">{leitura.erro}</p>;
  return (
    <>
      <p className="text-[11px] text-zinc-400 leading-snug">
        Ligadas a {codigo}: as páginas com a tag <span className="font-mono">{codigo}</span> no ai-memory.
      </p>
      {leitura.ligadas.length ? (
        <Lista paginas={leitura.ligadas} />
      ) : (
        <p className="text-[11px] text-zinc-500 leading-snug">Nenhuma ainda. A decisão gravada com essa tag aparece aqui.</p>
      )}
      {leitura.parecidas.length > 0 && (
        <>
          <p className="text-[11px] text-zinc-400 leading-snug pt-2">Parecidas pelo título (só busca, podem não ter relação):</p>
          <Lista paginas={leitura.parecidas} />
        </>
      )}
    </>
  );
}
