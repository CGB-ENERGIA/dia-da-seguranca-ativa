import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import { ArrowLeft, Camera, Download, LoaderCircle, X } from "lucide-react";
import { clsx } from "clsx";
import { useDados } from "../store/derivados";
import { useTema } from "../store/tema";
import { equipesDoFiltro, porColaborador, visitas, visitasPorEquipe } from "../lib/analytics";
import { imagensColaboradores, imagensEquipes } from "../lib/imagemRelatorio";
import { ACAO_CURTA, MESES_LONGO, SEMANAS_LONGO } from "../lib/dates";

const PAINEL = "Painel de Ações", COLAB = "Colaboradores", EQUIPES = "Equipes visitadas";
const RELATORIOS = [PAINEL, COLAB, EQUIPES];
type Fotos = Record<string, string[]>; // título → imagens (URLs)

/**
 * Prévia dos três relatórios, baixando todos ou só um. O Painel é a foto da própria tela (abre atrás da janela se
 * preciso); Colaboradores e Equipes saem em imagens verticais para WhatsApp.
 */
export default function FotoRelatorio() {
  const { f, filtradas, colabs, equipes, cfg } = useDados();
  const escuro = useTema(s => s.tema === "escuro");
  const navegar = useNavigate();
  const rotaAtual = useLocation().pathname;
  const [aberta, setAberta] = useState(false);
  const [completas, setCompletas] = useState(true);
  const [fotos, setFotos] = useState<Fotos>({});
  const [falhas, setFalhas] = useState<string[]>([]);
  const [gerando, setGerando] = useState(false);
  const [ampliado, setAmpliado] = useState<string | null>(null);
  const rodada = useRef(0); // muda a cada geração ou fechamento: resultado antigo é descartado
  const origem = useRef<string | null>(null);
  const urls = useRef<string[]>([]);

  const filtros = [
    String(f.ano),
    f.mes ? MESES_LONGO[f.mes - 1] : "todos os meses",
    f.semana ? `${SEMANAS_LONGO[f.semana - 1].replace(/^\d\.\s*/, "")} quarta` : "",
    f.base && `Base ${f.base}`, f.gerencia && `Gerência ${f.gerencia}`, f.grupo && `Grupo ${f.grupo}`, f.processo && `Processo ${f.processo}`,
    f.acao >= 0 ? ACAO_CURTA[f.acao] : "",
  ].filter(Boolean).join(" · ");

  const soltar = () => { urls.current.forEach(u => URL.revokeObjectURL(u)); urls.current = []; };
  const voltar = () => { if (origem.current) navegar(origem.current, { replace: true }); origem.current = null; };
  useEffect(() => () => { rodada.current++; soltar(); }, []);

  /* Mesmas contas das telas Colaboradores e Equipes. */
  const colaboradores = (listas: boolean) => {
    const lista = porColaborador(filtradas, colabs, f, cfg);
    return imagensColaboradores({ titulo: COLAB, filtros, escuro }, {
      total: lista.length,
      aderencia: lista.length ? lista.reduce((a, x) => a + x.aderencia, 0) / lista.length : 0,
      comAcao: lista.filter(x => x.acoes > 0).map(x => ({ nome: x.c.n, sub: `${x.c.b} · ${x.c.p}`, acoes: x.acoes, aderencia: x.aderencia })),
      semAcao: lista.filter(x => x.acoes === 0).map(x => x.c.n),
    }, listas);
  };
  const cobertura = (listas: boolean) => {
    const universo = equipesDoFiltro(equipes, f);
    const nomes = new Map(universo.map(e => [e.p, e]));
    const visitadas = new Set(filtradas.map(x => x.equipe));
    const nao = universo.filter(e => !visitadas.has(e.p)).map(e => ({ p: e.p, sub: `${e.pr} · ${e.b}` })).sort((a, b) => a.p.localeCompare(b.p));
    const porBase = new Map<string, Set<string>>();
    for (const x of filtradas) (porBase.get(x.base) ?? porBase.set(x.base, new Set()).get(x.base)!).add(`${x.chapa}|${x.equipe}|${x.q}`);
    return imagensEquipes({ titulo: EQUIPES, filtros, escuro }, {
      visitas: visitas(filtradas), ativas: universo.length, visitadas: universo.length - nao.length,
      taxa: universo.length ? (universo.length - nao.length) / universo.length : 0,
      porBase: [...porBase].map(([nome, s]) => ({ nome, valor: s.size })).sort((a, b) => b.valor - a.valor),
      mais: [...visitasPorEquipe(filtradas)].map(([p, s]) => ({ p, n: s.size, sub: nomes.get(p) ? `${nomes.get(p)!.pr} · ${nomes.get(p)!.b}` : "fora do cadastro" })).sort((a, b) => b.n - a.n),
      nao,
    }, listas);
  };

  const guardar = (titulo: string, blobs: Blob[]) => {
    const novas = blobs.map(b => URL.createObjectURL(b));
    urls.current.push(...novas);
    setFotos(v => ({ ...v, [titulo]: novas }));
  };

  /** `comPainel` é falso quando só as listas mudam: a foto do Painel continua valendo. */
  async function gerar(listas: boolean, comPainel: boolean) {
    const minha = ++rodada.current;
    setFalhas([]); setAmpliado(null); setGerando(true);
    if (comPainel) { soltar(); setFotos({}); }
    for (const [titulo, fazer] of [[COLAB, colaboradores], [EQUIPES, cobertura]] as const) {
      try {
        const blobs = await fazer(listas);
        if (rodada.current !== minha) return;
        guardar(titulo, blobs);
      } catch {
        if (rodada.current !== minha) return;
        setFalhas(v => [...v, titulo]);
      }
    }
    if (comPainel) {
      try {
        origem.current ??= rotaAtual;
        if (rotaAtual !== "/relatorio") navegar("/relatorio", { replace: true });
        const alvo = await esperarTela("/relatorio");
        if (rodada.current !== minha) return;
        const blob = await fotografar(alvo, PAINEL, filtros);
        if (rodada.current !== minha) return;
        guardar(PAINEL, [blob]);
      } catch {
        if (rodada.current !== minha) return;
        setFalhas(v => [...v, PAINEL]);
      }
      voltar();
    }
    setGerando(false);
  }

  const abrir = () => { setAberta(true); void gerar(completas, true); };
  const fechar = () => { rodada.current++; setAberta(false); setGerando(false); voltar(); soltar(); setFotos({}); };

  const baixar = async (titulos: string[]) => {
    const hoje = new Date().toLocaleDateString("sv-SE");
    for (const titulo of titulos) {
      const nome = titulo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "-");
      const lista = fotos[titulo] ?? [];
      for (const [i, url] of lista.entries()) {
        const a = document.createElement("a");
        a.href = url;
        a.download = `DSA_${nome}_${hoje}${lista.length > 1 ? `_${String(i + 1).padStart(2, "0")}` : ""}.png`;
        a.click();
        await pausa(400); // o navegador perde downloads simultâneos
      }
    }
  };

  const contagem = (n: number) => `${n} ${n === 1 ? "imagem" : "imagens"}`;
  const total = RELATORIOS.reduce((a, t) => a + (fotos[t]?.length ?? 0), 0);

  return (
    <>
      <button onClick={abrir} title="Fotografar relatórios" aria-label="Fotografar relatórios"
        className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] right-4 z-30 grid h-14 w-14 shrink-0 place-items-center rounded-full bg-vinho-700 text-white shadow-xl transition hover:bg-vinho-600 sm:static sm:h-11 sm:w-11 sm:rounded-xl sm:shadow-sm">
        <Camera size={18} />
      </button>
      {aberta && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Prévia dos relatórios" className="fixed inset-0 z-[60] flex h-[100dvh] flex-col bg-[#000]/80 p-3 backdrop-blur-sm sm:p-6">
          <div className="mx-auto flex min-h-0 w-full max-w-[1100px] flex-1 flex-col overflow-hidden rounded-3xl bg-card shadow-2xl">
            <div className="flex items-center gap-3 px-5 py-3">
              {ampliado && <button onClick={() => setAmpliado(null)} aria-label="Voltar às três prévias" className="grid h-11 w-11 place-items-center rounded-xl text-ink/50 hover:bg-soft"><ArrowLeft size={20} /></button>}
              <div className="min-w-0 flex-1">
                <div className="eyebrow">Prévia</div>
                <h2 className="display truncate text-[20px] text-brand">{ampliado ?? "Relatórios"}</h2>
              </div>
              <button onClick={fechar} aria-label="Fechar" className="grid h-11 w-11 place-items-center rounded-xl text-ink/50 hover:bg-soft"><X size={20} /></button>
            </div>
            <div className={clsx("rolagem min-h-0 flex-1 overflow-auto bg-ink/5 p-3", !ampliado && "grid content-start gap-4 md:grid-cols-3 md:grid-rows-1 md:content-stretch md:overflow-hidden")}>
              {(ampliado ? [ampliado] : RELATORIOS).map(titulo => {
                const paginas = fotos[titulo];
                return (
                  <section key={titulo} className={clsx("flex min-h-0 flex-col gap-2", !ampliado && "h-[52dvh] md:h-full")}>
                    {!ampliado && <h3 className="text-[13px] font-extrabold text-ink/70">{titulo}{paginas && <span className="font-semibold text-ink/40"> · {contagem(paginas.length)}</span>}</h3>}
                    <div className={clsx("rolagem min-h-0 flex-1 space-y-3", !ampliado && "overflow-y-auto")}>
                      {paginas ? paginas.map((url, i) => (
                        <button key={url} onClick={() => setAmpliado(ampliado ? null : titulo)} title={ampliado ? "Voltar" : "Ampliar"}
                          className={clsx("mx-auto block w-full", ampliado ? clsx("cursor-zoom-out", titulo === PAINEL ? "max-w-[900px]" : "max-w-[480px]") : "max-w-[320px] cursor-zoom-in")}>
                          <img src={url} alt={`${titulo}, imagem ${i + 1} de ${paginas.length}`} className="w-full rounded-xl shadow-lg" />
                        </button>
                      )) : (
                        <div className="grid h-full min-h-[160px] place-items-center px-4 text-center text-[13px] font-bold text-ink/55">
                          {falhas.includes(titulo) ? <p role="alert">Não consegui gerar esta imagem.</p> : <span className="flex items-center gap-3"><LoaderCircle className="animate-spin text-brand" /> Gerando…</span>}
                        </div>
                      )}
                    </div>
                    {!ampliado && <button className="btn btn-claro w-full" disabled={!paginas} onClick={() => void baixar([titulo])}><Download size={18} /> Baixar este</button>}
                  </section>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-3 px-5 py-4">
              <label className="flex cursor-pointer items-center gap-2 text-[13px] font-bold text-ink/65">
                <input type="checkbox" className="h-4 w-4 accent-[#701627]" checked={completas} disabled={gerando}
                  onChange={e => { setCompletas(e.target.checked); void gerar(e.target.checked, false); }} /> Listas completas
              </label>
              <button className="btn btn-vinho ml-auto w-full sm:w-auto" disabled={ampliado ? !fotos[ampliado] : gerando || !total}
                onClick={() => void baixar(ampliado ? [ampliado] : RELATORIOS)}>
                <Download size={18} /> {ampliado ? "Baixar este" : gerando ? "Gerando…" : `Baixar todos (${contagem(total)})`}
              </button>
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

async function fotografar(alvo: HTMLElement, titulo: string, filtros: string): Promise<Blob> {
  const { domToCanvas } = await import("modern-screenshot");
  alvo.classList.add("capturando");
  try {
    await revelar(alvo);
    const fundo = getComputedStyle(document.body).backgroundColor;
    const largura = alvo.offsetWidth, altura = alvo.scrollHeight;
    const escala = Math.min(2, 14000 / altura); // telas altas (celular): reduz para caber no limite do navegador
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
    alvo.classList.remove("capturando");
  }
}
