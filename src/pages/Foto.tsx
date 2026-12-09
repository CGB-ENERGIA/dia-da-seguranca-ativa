import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Camera, Check, Download, Images, LoaderCircle, Search, SwitchCamera, X } from "lucide-react";
import { useAuth } from "../store/auth";
import { useData } from "../store/data";
import { novoId, agora } from "../lib/dates";
import { obterLocal, coordTexto, type Local } from "../lib/geo";
import { carimbar } from "../lib/stamp";
import { salvarFoto } from "../lib/db";
import { agoraConfiavel, sincronizarRelogio } from "../lib/relogio";
import { baixar, nomeArquivo } from "./Lancar";

/** Foto avulsa (sem lançamento): escolhe a equipe, abre a câmera do app com carimbo e guarda na Galeria. */
export default function Foto() {
  const chapa = useAuth(s => s.perfil?.chapa ?? null);
  const colab = useData(s => (chapa ? s.mapa.get(chapa) : undefined));
  const video = useRef<HTMLVideoElement>(null);
  const equipes = useData(s => s.equipes);
  const removidas = useData(s => s.edicoes.removidas);
  const [equipe, setEquipe] = useState("");
  const [busca, setBusca] = useState("");
  const sugestoes = useMemo(() => {
    const q = busca.trim().toUpperCase(), ano = +agora(agoraConfiavel()).d.slice(0, 4);
    return equipes.filter(e => !removidas?.includes(e.p) && e.y.includes(ano) && (!q || e.p.includes(q) || e.pr.toUpperCase().includes(q)))
      .sort((a, b) => Number(b.b === colab?.b) - Number(a.b === colab?.b) || a.p.localeCompare(b.p)).slice(0, 7);
  }, [busca, equipes, removidas, colab]);
  const [lado, setLado] = useState<"environment" | "user">("environment");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [local, setLocal] = useState<Local | null>(null);
  const [erro, setErro] = useState("");
  const [processando, setProcessando] = useState(false);
  const [ultima, setUltima] = useState<{ blob: Blob; url: string; nome: string } | null>(null);

  useEffect(() => { void obterLocal().then(setLocal); void sincronizarRelogio(); }, []);
  useEffect(() => {
    if (!equipe) return; // a câmera só abre depois de escolher a equipe
    let vivo = true, s: MediaStream | null = null;
    setErro("");
    if (!navigator.mediaDevices?.getUserMedia) { setErro("Este navegador não permite abrir a câmera. Use o Chrome (Android) ou o Safari (iPhone) atualizado."); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: lado }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .then(m => { if (!vivo) { m.getTracks().forEach(t => t.stop()); return; } s = m; setStream(m); })
      .catch(() => vivo && setErro("Não consegui abrir a câmera. Permita o acesso à câmera nas configurações do navegador e tente de novo."));
    return () => { vivo = false; s?.getTracks().forEach(t => t.stop()); setStream(null); };
  }, [lado, equipe]);
  useEffect(() => { if (video.current && stream) { video.current.srcObject = stream; void video.current.play().catch(() => {}); } }, [stream]);
  useEffect(() => () => { if (ultima) URL.revokeObjectURL(ultima.url); }, [ultima]);

  const tirar = async () => {
    const v = video.current;
    if (!v || !v.videoWidth || !colab) return;
    setErro(""); setProcessando(true);
    try {
      await sincronizarRelogio();
      const quando = agoraConfiavel();
      let l = local;
      if (!l) { l = await obterLocal(); setLocal(l); }
      if (!l) { setErro("Ative a localização do aparelho (a foto leva o local carimbado)."); return; }
      const blob = await carimbar(v, v.videoWidth, v.videoHeight, { quando, nome: colab.n, chapa: colab.c, equipe, local: l.label, coordenadas: `${coordTexto(l.lat, l.lon)} ±${l.prec}m` });
      const a = agora(quando);
      const seg = String(quando.getSeconds()).padStart(2, "0");
      const nome = nomeArquivo(colab.c, equipe, a.d, a.t).replace(".jpg", `${seg}.jpg`);
      await salvarFoto(novoId(), blob, nome, l);
      setUltima({ blob, url: URL.createObjectURL(blob), nome });
    } catch { setErro("Não consegui gerar a foto. Tente de novo."); }
    finally { setProcessando(false); }
  };

  return (
    <div className="mx-auto max-w-[620px]">
      <div className="card mb-4 p-4">
        <div className="eyebrow mb-3">1 · Equipe</div>
        {equipe ? (
          <div className="flex items-center gap-3 rounded-2xl bg-soft px-4 py-3">
            <Check size={19} className="text-oliva" />
            <span className="flex-1 font-mono text-[16px] font-bold text-brand">{equipe}</span>
            <button onClick={() => { setEquipe(""); setBusca(""); setErro(""); }} aria-label="Trocar equipe" className="grid h-10 w-10 place-items-center rounded-xl text-ink/45 hover:bg-field"><X size={18} /></button>
          </div>
        ) : (
          <>
            <div className="relative">
              <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/35" />
              <input className="campo !h-14 !rounded-2xl !pl-11 uppercase" placeholder="PREFIXO DA EQUIPE" value={busca} onChange={e => setBusca(e.target.value)} />
            </div>
            <ul className="mt-2">
              {sugestoes.map(e => (
                <li key={e.p}>
                  <button onClick={() => setEquipe(e.p)} className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-3 text-left hover:bg-soft">
                    <span className="font-mono text-[14.5px] font-bold text-brand">{e.p}</span>
                    <span className="truncate text-[12px] font-semibold text-ink/45">{e.pr} · {e.b}</span>
                  </button>
                </li>
              ))}
              {!sugestoes.length && <li className="px-3 py-3 text-[13px] font-semibold text-ink/45">Nenhuma equipe encontrada.</li>}
            </ul>
          </>
        )}
      </div>
      {equipe && <>
      <div className="relative mx-auto max-h-[52dvh] w-full overflow-hidden rounded-3xl bg-vinho-950" style={{ aspectRatio: "3 / 4" }}>
        <video ref={video} playsInline muted autoPlay onLoadedMetadata={e => { const v = e.currentTarget; setTimeout(() => v.parentElement?.scrollIntoView({ behavior: "smooth", block: "start" }), 150); }} className="h-full w-full object-cover" style={{ transform: lado === "user" ? "scaleX(-1)" : undefined }} />
        <button onClick={() => setLado(x => (x === "environment" ? "user" : "environment"))} className="absolute left-3 top-3 flex h-9 items-center gap-2 rounded-full bg-black/50 px-3.5 text-[12.5px] font-bold text-white"><SwitchCamera size={16} /> {lado === "environment" ? "Frontal" : "Traseira"}</button>
        {processando && <div className="absolute inset-0 grid place-items-center bg-black/50"><LoaderCircle className="animate-spin text-white" size={34} /></div>}
      </div>
      {erro && <p role="alert" className="mt-3 text-[13px] font-bold text-vinho-500">{erro}</p>}
      <button className="btn btn-vinho mt-4 !h-14 w-full" disabled={!stream || processando} onClick={() => void tirar()}><Camera size={20} /> Tirar foto</button>
      </>}
      {ultima && (
        <div className="card mt-4 flex items-center gap-3 p-3">
          <img src={ultima.url} alt="Última foto tirada" className="h-16 w-16 rounded-xl object-cover" />
          <div className="min-w-0 flex-1 text-[13px] font-bold text-brand">Foto guardada na Galeria</div>
          <button className="btn btn-claro !h-11 !px-3.5" onClick={() => baixar(ultima.blob, ultima.nome)}><Download size={17} /> Salvar</button>
        </div>
      )}
      <Link to="/registrar/galeria" className="btn btn-claro mt-3 w-full"><Images size={18} /> Abrir galeria</Link>
    </div>
  );
}
