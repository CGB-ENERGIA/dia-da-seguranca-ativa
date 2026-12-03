import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { clsx } from "clsx";
import { Camera, ChevronRight, ClipboardCheck, Images, LockKeyhole } from "lucide-react";
import { useAuth } from "../store/auth";
import { useData } from "../store/data";
import { agora, brData, liberado, proximaQuarta } from "../lib/dates";
import { agoraConfiavel } from "../lib/relogio";
import { BotaoAviso } from "../components/AvisoFotos";

/** Tela inicial do registro: iniciar lançamento, tirar foto ou abrir a galeria. */
export default function Inicio() {
  const chapa = useAuth(s => s.perfil?.chapa ?? null);
  const colab = useData(s => (chapa ? s.mapa.get(chapa) : undefined));
  const aberto = liberado(agora(agoraConfiavel()));
  const p = proximaQuarta(agoraConfiavel());

  const opcoes = [
    { to: "/registrar/lancar", Icone: aberto ? ClipboardCheck : LockKeyhole, titulo: "Iniciar lançamento", texto: aberto ? "Registrar a ação de segurança de hoje" : `Reabre na quarta-feira, ${brData(p.d)}`, principal: true },
    { to: "/registrar/foto", Icone: Camera, titulo: "Tirar foto", texto: "Escolha a equipe e fotografe com carimbo" },
    { to: "/registrar/galeria", Icone: Images, titulo: "Galeria", texto: "Salve suas fotos: ficam aqui por 24 horas" },
  ];

  return (
    <div className="mx-auto max-w-[620px] pt-3">
      <div className="eyebrow">Olá{colab ? `, ${colab.n}` : ""}</div>
      <h2 className="display mt-1 text-[30px] leading-tight text-brand">O que você quer fazer?</h2>
      <div className="mt-5 space-y-4">
        {opcoes.map((o, i) => (
          <motion.div key={o.to} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06, duration: 0.4 }}>
            <Link to={o.to} className={clsx("flex items-center gap-4 rounded-3xl p-5 shadow-sm transition active:scale-[.98]", o.principal ? "bg-vinho-700 text-white" : "card text-ink")}>
              <span className={clsx("grid h-14 w-14 shrink-0 place-items-center rounded-2xl", o.principal ? "bg-white/15 text-ambar" : "bg-soft text-brand")}><o.Icone size={26} /></span>
              <span className="min-w-0 flex-1">
                <span className={clsx("display block text-[20px] leading-tight", !o.principal && "text-brand")}>{o.titulo}</span>
                <span className={clsx("mt-1 block text-[13px] font-semibold", o.principal ? "text-white/70" : "text-ink/50")}>{o.texto}</span>
              </span>
              <ChevronRight size={20} className={o.principal ? "text-white/60" : "text-ink/30"} />
            </Link>
          </motion.div>
        ))}
      </div>
      <BotaoAviso className="mt-5" />
    </div>
  );
}
