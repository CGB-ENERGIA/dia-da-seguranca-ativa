import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import { ArrowLeft, Camera, Download, LoaderCircle, X } from "lucide-react";
import { clsx } from "clsx";
import { useFiltros } from "../store/filtros";
import { ACAO_CURTA, MESES_LONGO, SEMANAS_LONGO } from "../lib/dates";

const RELATORIOS = [
  { rota: "/relatorio", titulo: "Painel de Ações" },
  { rota: "/relatorio/colaboradores", titulo: "Colaboradores" },
  { rota: "/relatorio/equipes", titulo: "Equipes visitadas" },
];
type Foto = { url: string };

/**
 * Fotografa Painel, Colaboradores e Equipes de uma vez (abre cada tela atrás da janela, fotografa e volta),
 * mostra a prévia das três e baixa em PNG uma ou todas.
 */
export default function FotoRelatorio() {
  const f = useFiltros(s => s.f);
  const navegar = useNavigate();
  const rotaAtual = useLocation().pathname;
  const [aberta, setAberta] = useState(false);
  const [completas, setCompletas] = useState(true);
  const [fotos, setFotos] = useState<Record<string, Foto>>({});
  const [falhas, setFalhas] = useState<string[]>([]);
  const [gerando, setGerando] = useState(false);
  const [ampliada, setAmpliada] = useState<string | null>(null);
  const rodada = useRef(0); // muda quando a janela fecha: a geração em andamento para
  const origem = useRef<string | null>(null);
  const urls = useRef<string[]>([]);

  const filtrosDe = (titulo: string) => [
    String(f.ano),
    f.mes ? MESES_LONGO[f.mes - 1] : "todos os meses",
    f.semana ? `${SEMANAS_LONGO[f.semana - 1].replace(/^\d\.\s*/, "")} quarta` : "",
    f.base && `Base ${f.base}`, f.gerencia && `Gerência ${f.gerencia}`, f.grupo && `Grupo ${f.grupo}`, f.processo && `Processo ${f.processo}`,
    titulo === "Painel de Ações" && f.acao >= 0 ? ACAO_CURTA[f.acao] : "",
  ].filter(Boolean).join(" · ");

  const soltar = () => { urls.current.forEach(u => URL.revokeObjectURL(u)); urls.current = []; };
  const voltar = () => { if (origem.current) navegar(origem.current, { replace: true }); origem.current = null; };
  useEffect(() => () => { rodada.current++; soltar(); }, []);

  async function gerar(listas: boolean) {
    const minha = ++rodada.current;
    origem.current ??= rotaAtual;
    soltar(); setFotos({}); setFalhas([]); setAmpliada(null); setGerando(true);
    for (const r of RELATORIOS) {
      try {
        navegar(r.rota, { replace: true });
        const alvo = await esperarTela(r.rota);
        if (rodada.current !== minha) return;
        const blob = await fotografar(alvo, r.titulo, filtrosDe(r.titulo), listas && r.rota !== "/relatorio");
        if (rodada.current !== minha) return;
        const url = URL.createObjectURL(blob);
        urls.current.push(url);
        setFotos(v => ({ ...v, [r.rota]: { url } }));
      } catch {
        if (rodada.current !== minha) return;
        setFalhas(v => [...v, r.rota]);
      }
    }
    setGerando(false);
    voltar();
  }

  const abrir = () => { setAberta(true); void gerar(completas); };
  const fechar = () => { rodada.current++; setAberta(false); setGerando(false); voltar(); soltar(); setFotos({}); };

  const baixar = (rota: string) => {
    const foto = fotos[rota], r = RELATORIOS.find(x => x.rota === rota)!;
    if (!foto) return;
    const a = document.createElement("a");
    const hoje = new Date().toLocaleDateString("sv-SE");
    a.href = foto.url;
    a.download = `DSA_${r.titulo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "-")}_${hoje}.png`;
    a.click();
  };
  const baixarTodas = async () => {
    for (const r of RELATORIOS) { baixar(r.rota); await pausa(400); } // o navegador perde downloads simultâneos
  };

  const prontas = RELATORIOS.filter(r => fotos[r.rota]).length;
  const mostradas = ampliada ? RELATORIOS.filter(r => r.rota === ampliada) : RELATORIOS;

  return (
    <>
      <button onClick={abrir} title="Fotografar relatórios" aria-label="Fotografar relatórios"
        className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] right-4 z-30 grid h-14 w-14 shrink-0 place-items-center rounded-full bg-vinho-700 text-white shadow-xl transition hover:bg-vinho-600 sm:static sm:h-11 sm:w-11 sm:rounded-xl sm:shadow-sm">
        <Camera size={18} />
      </button>
      {aberta && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Prévia dos relatórios" className="fixed inset-0 z-[60] flex h-[100dvh] flex-col bg-[#000]/80 p-3 backdrop-blur-sm sm:p-6">
          <div className="mx-auto flex min-h-0 w-full max-w-[1280px] flex-1 flex-col overflow-hidden rounded-3xl bg-card shadow-2xl">
            <div className="flex items-center gap-3 px-5 py-3">
              {ampliada && <button onClick={() => setAmpliada(null)} aria-label="Voltar às três prévias" className="grid h-11 w-11 place-items-center rounded-xl text-ink/50 hover:bg-soft"><ArrowLeft size={20} /></button>}
              <div className="min-w-0 flex-1">
                <div className="eyebrow">Prévia</div>
                <h2 className="display truncate text-[20px] text-brand">{ampliada ? mostradas[0].titulo : "Relatórios"}</h2>
              </div>
              <button onClick={fechar} aria-label="Fechar" className="grid h-11 w-11 place-items-center rounded-xl text-ink/50 hover:bg-soft"><X size={20} /></button>
            </div>
            <div className={clsx("rolagem min-h-0 flex-1 overflow-auto bg-ink/5 p-3", !ampliada && "grid content-start gap-3 md:grid-cols-3 md:grid-rows-1 md:content-stretch md:overflow-hidden")}>
              {mostradas.map(r => {
                const foto = fotos[r.rota];
                return (
                  <section key={r.rota} className={clsx("flex min-h-0 flex-col gap-2", !ampliada && "h-[46dvh] md:h-full")}>
                    {!ampliada && <h3 className="text-[13px] font-extrabold text-ink/70">{r.titulo}</h3>}
                    <div className={clsx("rolagem min-h-0 flex-1 rounded-xl", !ampliada && "overflow-y-auto bg-card shadow")}>
                      {foto ? (
                        <button onClick={() => setAmpliada(ampliada ? null : r.rota)} title={ampliada ? "Voltar" : "Ampliar"} className={clsx("block w-full", ampliada ? "cursor-zoom-out" : "cursor-zoom-in")}>
                          <img src={foto.url} alt={`Imagem do relatório ${r.titulo}`} className="mx-auto w-full max-w-[900px] rounded-xl" />
                        </button>
                      ) : (
                        <div className="grid h-full min-h-[160px] place-items-center px-4 text-center text-[13px] font-bold text-ink/55">
                          {falhas.includes(r.rota) ? <p role="alert">Não consegui gerar esta imagem.</p> : <span className="flex items-center gap-3"><LoaderCircle className="animate-spin text-brand" /> Gerando…</span>}
                        </div>
                      )}
                    </div>
                    {!ampliada && <button className="btn btn-claro w-full" disabled={!foto} onClick={() => baixar(r.rota)}><Download size={18} /> Baixar este</button>}
                  </section>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-3 px-5 py-4">
              <label className="flex cursor-pointer items-center gap-2 text-[13px] font-bold text-ink/65">
                <input type="checkbox" className="h-4 w-4 accent-[#701627]" checked={completas} disabled={gerando}
                  onChange={e => { setCompletas(e.target.checked); void gerar(e.target.checked); }} /> Listas completas
              </label>
              {ampliada
                ? <button className="btn btn-vinho ml-auto w-full sm:w-auto" disabled={!fotos[ampliada]} onClick={() => baixar(ampliada)}><Download size={18} /> Baixar este</button>
                : <button className="btn btn-vinho ml-auto w-full sm:w-auto" disabled={gerando || !prontas} onClick={() => void baixarTodas()}><Download size={18} /> {gerando ? `Gerando ${prontas} de 3…` : "Baixar todos"}</button>}
            </div>
          </div>
        </div>, document.body)}
    </>
  );
}

/** A tela pedida demora um instante para ser montada depois da troca de rota. */
async function esperarTela(rota: string): Promise<HTMLElement> {
  for (let i = 0; i < 60; i++) {
    const el = document.querySelector<HTMLElement>(`#relatorio-conteudo[data-rota="${rota}"]`);
    if (el) return el;
    await pausa(50);
  }
  throw new Error("tela não abriu");
}

const carregarImagem = (src: string) => new Promise<HTMLImageElement | null>(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

const pausa = (ms: number) => new Promise(ok => setTimeout(ok, ms));

/** Espera a tela desenhar de fato (com limite, caso o navegador esteja segurando os quadros). */
const quadros = () => Promise.race([new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))), pausa(1500)]);

/** Cartões e números só animam quando aparecem na tela: percorre o relatório antes de fotografar. */
async function revelar(alvo: HTMLElement) {
  const rolo = alvo.closest("main");
  if (rolo) {
    const antes = rolo.scrollTop;
    for (let y = 0; y < rolo.scrollHeight; y += Math.max(200, rolo.clientHeight * 0.6)) { rolo.scrollTop = y; await quadros(); await pausa(60); }
    rolo.scrollTop = rolo.scrollHeight; await quadros(); await pausa(60);
    rolo.scrollTop = antes;
  }
  await pausa(1600); // termina as animações
  await quadros();
}

async function fotografar(alvo: HTMLElement, titulo: string, filtros: string, completas: boolean): Promise<Blob> {
  const { domToCanvas } = await import("modern-screenshot");
  alvo.classList.add("capturando");
  try {
    await revelar(alvo); // antes de abrir as listas: o percurso fica curto
    if (completas) { alvo.classList.add("listas-completas"); await quadros(); }
    const fundo = getComputedStyle(document.body).backgroundColor;
    const largura = alvo.offsetWidth, altura = alvo.scrollHeight;
    const escala = Math.min(2, 14000 / altura); // listas longas: reduz para caber no limite do navegador
    const corpo = await domToCanvas(alvo, {
      scale: escala, width: largura, height: altura, backgroundColor: fundo,
      filter: no => !(no instanceof Element && no.hasAttribute("data-sem-foto")),
    });
    const m = Math.round(24 * escala), cab = Math.round(96 * escala), rodape = Math.round(34 * escala);
    const c = document.createElement("canvas");
    c.width = corpo.width + m * 2; c.height = corpo.height + cab + rodape + m;
    const g = c.getContext("2d")!;
    g.fillStyle = fundo; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "#4a0f1d"; g.fillRect(0, 0, c.width, cab - m / 2);
    const logo = await carregarImagem(`${import.meta.env.BASE_URL}logo-cgb-branco.png`);
    const alturaFaixa = cab - m / 2;
    let x = m;
    if (logo) { const h = 38 * escala, w = (logo.width / logo.height) * h; g.drawImage(logo, x, (alturaFaixa - h) / 2, w, h); x += w + 18 * escala; }
    const fonte = (peso: number, px: number) => `${peso} ${px * escala}px "Manrope Variable", system-ui, sans-serif`;
    g.textBaseline = "alphabetic"; g.fillStyle = "#fff"; g.font = fonte(800, 20);
    g.fillText(`Dia da Segurança Ativa · ${titulo}`, x, alturaFaixa / 2 - 3 * escala, c.width - x - m);
    g.fillStyle = "rgba(255,255,255,.75)"; g.font = fonte(600, 13);
    g.fillText(filtros, x, alturaFaixa / 2 + 19 * escala, c.width - x - m);
    g.drawImage(corpo, m, cab);
    g.fillStyle = "#8a7479"; g.font = fonte(600, 11);
    g.fillText(`Gerado em ${new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} · CGB Energia`, m, c.height - 14 * escala);
    return await new Promise<Blob>((ok, falha) => c.toBlob(b => (b ? ok(b) : falha(new Error("imagem vazia"))), "image/png"));
  } finally {
    alvo.classList.remove("capturando", "listas-completas");
  }
}
