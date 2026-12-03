import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Camera, Download, Images, LoaderCircle, SwitchCamera } from "lucide-react";
import { useAuth } from "../store/auth";
import { useData } from "../store/data";
import { novoId, agora } from "../lib/dates";
import { obterLocal, coordTexto, type Local } from "../lib/geo";
import { carimbar } from "../lib/stamp";
import { salvarFoto } from "../lib/db";
import { agoraConfiavel, sincronizarRelogio } from "../lib/relogio";
import { baixar } from "./Lancar";

/** Foto avulsa (sem lançamento): câmera dentro do app, com carimbo; fica guardada na Galeria. */
export default function Foto() {
  const chapa = useAuth(s => s.perfil?.chapa ?? null);
  const colab = useData(s => (chapa ? s.mapa.get(chapa) : undefined));
  const video = useRef<HTMLVideoElement>(null);
  const [lado, setLado] = useState<"environment" | "user">("environment");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [local, setLocal] = useState<Local | null>(null);
  const [erro, setErro] = useState("");
  const [processando, setProcessando] = useState(false);
  const [ultima, setUltima] = useState<{ blob: Blob; url: string; nome: string } | null>(null);

  useEffect(() => { void obterLocal().then(setLocal); void sincronizarRelogio(); }, []);
  useEffect(() => {
    let vivo = true, s: MediaStream | null = null;
    setErro("");
    if (!navigator.mediaDevices?.getUserMedia) { setErro("Este navegador não permite abrir a câmera. Use o Chrome (Android) ou o Safari (iPhone) atualizado."); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: lado }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .then(m => { if (!vivo) { m.getTracks().forEach(t => t.stop()); return; } s = m; setStream(m); })
      .catch(() => vivo && setErro("Não consegui abrir a câmera. Permita o acesso à câmera nas configurações do navegador e tente de novo."));
    return () => { vivo = false; s?.getTracks().forEach(t => t.stop()); setStream(null); };
  }, [lado]);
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
      const blob = await carimbar(v, v.videoWidth, v.videoHeight, { quando, nome: colab.n, chapa: colab.c, local: l.label, coordenadas: `${coordTexto(l.lat, l.lon)} ±${l.prec}m` });
      const a = agora(quando);
      const seg = String(quando.getSeconds()).padStart(2, "0");
      const nome = `DSA_${colab.c}_FOTO_${a.d.replace(/-/g, "")}-${a.t.replace(":", "")}${seg}.jpg`;
      await salvarFoto(novoId(), blob, nome);
      setUltima({ blob, url: URL.createObjectURL(blob), nome });
    } catch { setErro("Não consegui gerar a foto. Tente de novo."); }
    finally { setProcessando(false); }
  };

  return (
    <div className="mx-auto max-w-[620px]">
      <div className="relative mx-auto max-h-[52dvh] w-full overflow-hidden rounded-3xl bg-vinho-950" style={{ aspectRatio: "3 / 4" }}>
        <video ref={video} playsInline muted autoPlay className="h-full w-full object-cover" style={{ transform: lado === "user" ? "scaleX(-1)" : undefined }} />
        <button onClick={() => setLado(x => (x === "environment" ? "user" : "environment"))} className="absolute left-3 top-3 flex h-9 items-center gap-2 rounded-full bg-black/50 px-3.5 text-[12.5px] font-bold text-white"><SwitchCamera size={16} /> {lado === "environment" ? "Frontal" : "Traseira"}</button>
        {processando && <div className="absolute inset-0 grid place-items-center bg-black/50"><LoaderCircle className="animate-spin text-white" size={34} /></div>}
      </div>
      {erro && <p role="alert" className="mt-3 text-[13px] font-bold text-vinho-500">{erro}</p>}
      <button className="btn btn-vinho mt-4 !h-14 w-full" disabled={!stream || processando} onClick={() => void tirar()}><Camera size={20} /> Tirar foto</button>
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
