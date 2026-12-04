import { animate, useInView, useMotionValue, useTransform, motion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { clsx } from "clsx";
import { ChevronDown, Eye, EyeOff, Info as IconeInfo, Moon, Sun } from "lucide-react";
import { AJUDA } from "../lib/ajuda";
import { useTema } from "../store/tema";

const BASE = import.meta.env.BASE_URL;

export function Logo({ branco, className }: { branco?: boolean; className?: string }) {
  return (
    <img
      src={`${BASE}${branco ? "logo-cgb-branco.png" : "logo-cgb.png"}`}
      alt="CGB Energia"
      width={1512}
      height={596}
      draggable={false}
      className={clsx("select-none object-contain", className)}
    />
  );
}

/** Número que "rola" até o valor (reanima a cada mudança). */
export function CountUp({ valor, className, dec = 0 }: { valor: number; className?: string; dec?: number }) {
  const mv = useMotionValue(0);
  const txt = useTransform(mv, v => v.toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec }));
  const ref = useRef<HTMLSpanElement>(null);
  const vis = useInView(ref, { once: true });
  useEffect(() => {
    if (!vis) return;
    const c = animate(mv, valor, { duration: 0.9, ease: [0.22, 1, 0.36, 1] });
    return () => c.stop();
  }, [valor, vis, mv]);
  return <motion.span ref={ref} className={clsx("num", className)}>{txt}</motion.span>;
}

export function Select({ rotulo, valor, onChange, opcoes, className, neutro }: {
  rotulo: string; neutro?: boolean; valor: string | number; onChange: (v: string) => void;
  opcoes: { v: string | number; t: string }[]; className?: string;
}) {
  const ativo = !neutro && String(valor) !== "" && String(valor) !== "0";
  return (
    <label className={clsx("group relative block min-w-[104px] shrink-0", className)}>
      <span className="eyebrow absolute left-3.5 top-2 pointer-events-none !text-[9.5px]">{rotulo}</span>
      <select
        value={valor}
        onChange={e => onChange(e.target.value)}
        className={clsx(
          "w-full h-[52px] appearance-none rounded-2xl border pl-3.5 pr-8 pt-[18px] text-[16px] font-bold sm:text-[14px] outline-none cursor-pointer transition",
          ativo ? "border-vinho-600/60 bg-soft text-brand" : "border-ink/10 bg-field text-ink",
          "focus:ring-4 focus:ring-vinho-600/15",
        )}
      >
        {opcoes.map(o => <option key={o.v} value={o.v}>{o.t}</option>)}
      </select>
      <ChevronDown size={15} className="pointer-events-none absolute right-3 top-[19px] text-ink/40" />
    </label>
  );
}

/** Ícone "i": abre uma explicação (o que é, como ler, por que importa). `k` é a chave em lib/ajuda.ts. */
export function Info({ k, claro, className }: { k: string; claro?: boolean; className?: string }) {
  const a = AJUDA[k];
  const [aberto, setAberto] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0, w: 320 });
  const btn = useRef<HTMLButtonElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!aberto || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const w = Math.min(330, window.innerWidth - 24);
    const x = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2));
    const h = caixa.current?.offsetHeight ?? 220;
    const y = r.bottom + 10 + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 10) : r.bottom + 10;
    setPos({ x, y, w });
  }, [aberto]);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: Event) => { const t = e.target as Node; if (!caixa.current?.contains(t) && !btn.current?.contains(t)) setAberto(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    const fecha = () => setAberto(false);
    document.addEventListener("pointerdown", fora); document.addEventListener("keydown", esc);
    window.addEventListener("scroll", fecha, true); window.addEventListener("resize", fecha);
    return () => { document.removeEventListener("pointerdown", fora); document.removeEventListener("keydown", esc); window.removeEventListener("scroll", fecha, true); window.removeEventListener("resize", fecha); };
  }, [aberto]);
  if (!a) return null;
  return (
    <>
      <button data-sem-foto ref={btn} type="button" onClick={e => { e.stopPropagation(); setAberto(v => !v); }} aria-label="O que é este dado?" aria-expanded={aberto} title="O que é, como ler e por que importa"
        className={clsx("inline-grid h-6 w-6 shrink-0 place-items-center rounded-full transition active:scale-90", claro ? "text-white/60 hover:bg-white/15 hover:text-white" : "text-ink/40 hover:bg-soft hover:text-brand", aberto && (claro ? "bg-white/20 text-white" : "bg-soft text-brand"), className)}>
        <IconeInfo size={15} />
      </button>
      {aberto && createPortal(
        <div ref={caixa} role="dialog" style={{ position: "fixed", left: pos.x, top: pos.y, width: pos.w, zIndex: 100 }}
          className="rounded-2xl border border-ink/10 bg-card p-4 text-left shadow-2xl">
          {([["O que é", a.o], ["Como ler", a.l], ["Por que importa", a.i]] as const).map(([t, x]) => (
            <div key={t} className="mb-2.5 last:mb-0">
              <div className="eyebrow !text-[10px]">{t}</div>
              <p className="mt-0.5 text-[13px] font-medium leading-relaxed text-ink/75">{x}</p>
            </div>
          ))}
        </div>, document.body)}
    </>
  );
}

export function Card({ titulo, sub, direita, children, className, delay = 0, info }: {
  titulo?: string; sub?: string; direita?: ReactNode; children: ReactNode; className?: string; delay?: number; info?: string;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
      className={clsx("card p-5 sm:p-6 min-w-0", className)}
    >
      {(titulo || direita) && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            {titulo && <h3 className="display flex items-center gap-1.5 text-[26px] leading-none text-brand">{titulo}{info && <Info k={info} />}</h3>}
            {sub && <p className="mt-1.5 text-[12.5px] font-medium text-ink/50">{sub}</p>}
          </div>
          {direita}
        </header>
      )}
      {children}
    </motion.section>
  );
}

export const Vazio = ({ texto = "Sem dados para este filtro." }: { texto?: string }) => (
  <div className="grid h-full min-h-[120px] place-items-center text-[13px] font-semibold text-ink/35">{texto}</div>
);

export function TemaToggle({ escuro }: { escuro?: boolean }) {
  const { tema, alternar } = useTema();
  const noEscuro = tema === "escuro";
  return (
    <button onClick={alternar} aria-label={noEscuro ? "Usar tema claro" : "Usar tema escuro"} title={noEscuro ? "Tema claro" : "Tema escuro"}
      className={clsx("relative grid h-11 w-11 place-items-center overflow-hidden rounded-xl shadow-sm transition active:scale-95",
        escuro ? "bg-white/10 text-white hover:bg-white/20" : "bg-field text-brand hover:bg-soft")}>
      <motion.span key={tema} initial={{ y: 16, rotate: -50, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 18 }}>
        {noEscuro ? <Sun size={19} /> : <Moon size={19} />}
      </motion.span>
    </button>
  );
}

/** Campo de senha com botão para mostrar/ocultar. */
export function CampoSenha({ valor, onChange, className, ...resto }: { valor: string; onChange: (v: string) => void; className?: string } &
  Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "className">) {
  const [ver, setVer] = useState(false);
  return (
    <div className="relative">
      <input {...resto} type={ver ? "text" : "password"} value={valor} onChange={e => onChange(e.target.value)} className={clsx("campo !pr-12", className)} />
      <button type="button" onClick={() => setVer(v => !v)} aria-label={ver ? "Ocultar senha" : "Mostrar senha"} aria-pressed={ver} title={ver ? "Ocultar senha" : "Mostrar senha"}
        className="absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-xl text-ink/45 transition hover:bg-soft hover:text-brand">
        {ver ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}
