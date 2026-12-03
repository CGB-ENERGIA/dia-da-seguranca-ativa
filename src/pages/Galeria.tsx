import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { BellRing, Camera, Download, LoaderCircle, Search, X } from "lucide-react";
import { Card, Vazio } from "../components/ui";
import { useAuth } from "../store/auth";
import { listarFotos } from "../lib/db";
import { brData } from "../lib/dates";
import { falta, textoFalta, useRetencao } from "../lib/retencao";
import { baixar } from "./Lancar";

interface Item { id: string; blob: Blob; nome: string; url: string; ordem: string; dia: string; hora: string; equipe: string }

/** DSA_<chapa>_<equipe>_<aaaammdd>-<hhmm[ss]>[_n].jpg → equipe, dia e hora. */
const dadosDe = (nome: string) => {
  const m = nome.match(/^DSA_\d+_(.+)_(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{0,2})(?:_\d+)?\.jpg$/i);
  if (!m) return { ordem: "", dia: "", hora: "", equipe: "" };
  return { equipe: m[1] === "FOTO" ? "" : m[1], dia: `${m[2]}-${m[3]}-${m[4]}`, hora: `${m[5]}:${m[6]}`, ordem: `${m[2]}${m[3]}${m[4]}${m[5]}${m[6]}${m[7]}` };
};

const diaSemana = (dia: string) => (dia ? new Date(`${dia}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long" }) : "");

/** Todas as fotos que este observador tirou pelo app neste aparelho, por data, com busca pelo prefixo da equipe. */
export default function Galeria() {
  const chapa = useAuth(s => s.perfil?.chapa ?? null);
  const [fotos, setFotos] = useState<Item[] | null>(null);
  const [busca, setBusca] = useState("");
  const [aberta, setAberta] = useState<Item | null>(null);
  const [salvando, setSalvando] = useState(false);
  const versao = useRetencao(s => s.versao); // fotos vencidas foram apagadas: recarrega
  const [permissao, setPermissao] = useState(() => (typeof Notification === "undefined" ? "denied" : Notification.permission));

  useEffect(() => {
    let urls: string[] = [], vivo = true;
    void listarFotos().then(todas => {
      if (!vivo) return;
      const minhas = todas.filter(f => f.nome.startsWith(`DSA_${chapa}_`)).map(f => ({ ...f, url: URL.createObjectURL(f.blob), ...dadosDe(f.nome) }));
      urls = minhas.map(f => f.url);
      setFotos(minhas.sort((a, b) => b.ordem.localeCompare(a.ordem)));
    });
    return () => { vivo = false; urls.forEach(u => URL.revokeObjectURL(u)); };
  }, [chapa, versao]);

  const filtradas = useMemo(() => {
    const q = busca.trim().toUpperCase();
    return (fotos ?? []).filter(f => !q || f.equipe.toUpperCase().includes(q));
  }, [fotos, busca]);

  const porDia = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const f of filtradas) (m.get(f.dia) ?? m.set(f.dia, []).get(f.dia)!).push(f);
    return [...m];
  }, [filtradas]);

  const salvarVarias = async (lista: Item[]) => {
    setSalvando(true);
    for (const f of lista) { baixar(f.blob, f.nome); await new Promise(ok => setTimeout(ok, 500)); }
    setSalvando(false);
  };

  return (
    <div className="mx-auto max-w-[860px]">
      <Card titulo="Galeria" sub={fotos ? `${filtradas.length} foto${filtradas.length === 1 ? "" : "s"}${busca.trim() ? " na busca" : " neste aparelho"}` : undefined}
        direita={<Link to="/registrar/foto" className="btn btn-vinho !h-11 !px-4 text-[13px]"><Camera size={17} /> Tirar foto</Link>}>
        {!fotos ? <div className="grid min-h-[120px] place-items-center"><LoaderCircle className="animate-spin text-brand" /></div>
          : !fotos.length ? <Vazio texto="Nenhuma foto na Galeria. Cada foto fica aqui por 24 horas." />
          : (
            <>
              <p className="mb-3 rounded-2xl bg-ambar/20 px-4 py-3 text-[12.5px] font-bold leading-snug text-ink">As fotos são apagadas 24 horas depois de tiradas. Salve no celular as que precisar guardar.</p>
              {permissao === "default" && <button onClick={() => void Notification.requestPermission().then(setPermissao)} className="btn btn-claro mb-3 w-full"><BellRing size={18} /> Avisar 1 h antes de apagar</button>}
              <div className="relative mb-3">
                <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/35" />
                <input className="campo !h-12 !rounded-2xl !pl-11 uppercase" placeholder="BUSCAR PELO PREFIXO" aria-label="Buscar pelo prefixo da equipe" value={busca} onChange={e => setBusca(e.target.value)} />
              </div>
              {!filtradas.length ? <Vazio texto="Nenhuma foto dessa equipe." /> : (
                <>
                  <button className="btn btn-claro w-full" disabled={salvando} onClick={() => void salvarVarias(filtradas)}><Download size={18} /> {salvando ? "Salvando…" : `Salvar ${busca.trim() ? "as da busca" : "todas"} no celular`}</button>
                  {porDia.map(([dia, lista]) => (
                    <section key={dia} className="mt-5">
                      <header className="mb-2 flex items-baseline justify-between gap-3">
                        <h3 className="text-[15px] font-extrabold text-brand">{dia ? brData(dia) : "Sem data"} <span className="text-[12px] font-semibold text-ink/45">{diaSemana(dia)}</span></h3>
                        <span className="num text-[12px] font-bold text-ink/40">{lista.length}</span>
                      </header>
                      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                        {lista.map(f => (
                          <li key={f.id} className="min-w-0">
                            <button onClick={() => setAberta(f)} aria-label={`Abrir foto ${f.equipe} ${f.hora}`} className="block w-full text-left">
                              <img src={f.url} alt="" loading="lazy" decoding="async" className="aspect-square w-full rounded-xl bg-ink/5 object-cover" />
                              <span className="mt-1 block truncate font-mono text-[10.5px] font-bold text-brand">{f.equipe || "Sem equipe"}</span>
                              <span className="num block text-[10.5px] font-semibold text-ink/40">{f.hora}</span>
                              <span className="num block truncate text-[10.5px] font-bold text-vinho-500">{textoFalta(Math.max(0, falta(f.nome)))}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </>
              )}
            </>
          )}
      </Card>
      {aberta && createPortal(
        <div role="dialog" aria-label="Foto" className="fixed inset-0 z-50 flex h-[100dvh] flex-col bg-black p-4">
          <div className="flex items-center justify-between text-white">
            <span className="text-[13px] font-bold">{aberta.equipe || "Sem equipe"} · {aberta.dia && brData(aberta.dia)} {aberta.hora}</span>
            <button onClick={() => setAberta(null)} aria-label="Fechar" className="grid h-11 w-11 place-items-center rounded-full bg-white/15"><X size={20} /></button>
          </div>
          <img src={aberta.url} alt="Foto carimbada" className="min-h-0 w-full flex-1 object-contain py-3" />
          <button className="btn btn-vinho !h-14 w-full shrink-0" onClick={() => baixar(aberta.blob, aberta.nome)}><Download size={20} /> Salvar no celular</button>
        </div>, document.body)}
    </div>
  );
}
