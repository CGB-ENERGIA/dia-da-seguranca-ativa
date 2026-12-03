import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BellRing, Clock3 } from "lucide-react";
import { useAuth } from "../store/auth";
import { useRetencao, verificarRetencao } from "../lib/retencao";

/** Apaga as fotos vencidas e avisa, na tela e por notificação, quando falta menos de 1 h. */
export default function AvisoFotos() {
  const chapa = useAuth(s => s.perfil?.chapa ?? null);
  const { vencendo, minutos } = useRetencao();
  const [permissao, setPermissao] = useState(() => (typeof Notification === "undefined" ? "denied" : Notification.permission));

  useEffect(() => {
    const checar = () => void verificarRetencao(chapa);
    checar();
    const i = setInterval(checar, 60_000);
    document.addEventListener("visibilitychange", checar);
    return () => { clearInterval(i); document.removeEventListener("visibilitychange", checar); };
  }, [chapa, permissao]);

  if (!vencendo) return null;
  return (
    <div role="alert" className="mx-auto mb-3 flex max-w-[860px] flex-wrap items-center gap-3 rounded-2xl bg-ambar px-4 py-3 text-vinho-950">
      <Clock3 size={20} className="shrink-0" />
      <p className="min-w-0 flex-1 text-[13px] font-bold leading-snug">
        {vencendo} {vencendo === 1 ? "foto será apagada" : "fotos serão apagadas"} em até {minutos} min.
      </p>
      <Link to="/registrar/galeria" className="rounded-xl bg-vinho-950 px-3.5 py-2 text-[12.5px] font-extrabold text-white">Salvar agora</Link>
      {permissao === "default" && (
        <button onClick={() => void Notification.requestPermission().then(setPermissao)} className="flex w-full items-center gap-2 text-left text-[12px] font-bold underline underline-offset-2">
          <BellRing size={14} /> Quero ser avisado por notificação
        </button>
      )}
    </div>
  );
}
