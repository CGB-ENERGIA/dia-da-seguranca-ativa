import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, Download, LoaderCircle, X } from "lucide-react";
import { useFiltros } from "../store/filtros";
import { ACAO_CURTA, MESES_LONGO, SEMANAS_LONGO } from "../lib/dates";

/** Fotografa o relatório aberto (Painel, Colaboradores ou Equipes): mostra a prévia e baixa em PNG. */
export default function FotoRelatorio({ titulo }: { titulo: string }) {
  const f = useFiltros(s => s.f);
  const [aberta, setAberta] = useState(false);
  const [completas, setCompletas] = useState(true);
  const [foto, setFoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [erro, setErro] = useState("");

  const filtros = [
    String(f.ano),
    f.mes ? MESES_LONGO[f.mes - 1] : "todos os meses",
    f.semana ? `${SEMANAS_LONGO[f.semana - 1].replace(/^\d\.\s*/, "")} quarta` : "",
    f.base && `Base ${f.base}`, f.gerencia && `Gerência ${f.gerencia}`, f.grupo && `Grupo ${f.grupo}`, f.processo && `Processo ${f.processo}`,
    titulo === "Painel de Ações" && f.acao >= 0 ? ACAO_CURTA[f.acao] : "",
  ].filter(Boolean).join(" · ");

  useEffect(() => {
    if (!aberta) return;
    let vivo = true;
    setFoto(null); setErro("");
    void fotografar(titulo, filtros, completas)
      .then(blob => { if (vivo) setFoto({ blob, url: URL.createObjectURL(blob) }); })
      .catch(() => vivo && setErro("Não consegui gerar a imagem. Tente de novo ou desmarque as listas completas."));
    return () => { vivo = false; };
  }, [aberta, completas, titulo, filtros]);
  useEffect(() => () => { if (foto) URL.revokeObjectURL(foto.url); }, [foto]);

  const baixar = () => {
    if (!foto) return;
    const a = document.createElement("a");
    const hoje = new Date().toLocaleDateString("sv-SE");
    a.href = foto.url;
    a.download = `DSA_${titulo.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, "-")}_${hoje}.png`;
    a.click();
  };

  return (
    <>
      <button onClick={() => setAberta(true)} title="Fotografar relatório" aria-label="Fotografar relatório"
        className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] right-4 z-30 grid h-14 w-14 shrink-0 place-items-center rounded-full bg-vinho-700 text-white shadow-xl transition hover:bg-vinho-600 sm:static sm:h-11 sm:w-11 sm:rounded-xl sm:shadow-sm">
        <Camera size={18} />
      </button>
      {aberta && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Prévia do relatório" className="fixed inset-0 z-[60] flex h-[100dvh] flex-col bg-[#000]/80 p-3 backdrop-blur-sm sm:p-6">
          <div className="mx-auto flex min-h-0 w-full max-w-[1100px] flex-1 flex-col overflow-hidden rounded-3xl bg-card shadow-2xl">
            <div className="flex items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <div className="eyebrow">Prévia</div>
                <h2 className="display truncate text-[20px] text-brand">{titulo}</h2>
              </div>
              <button onClick={() => setAberta(false)} aria-label="Fechar" className="grid h-11 w-11 place-items-center rounded-xl text-ink/50 hover:bg-soft"><X size={20} /></button>
            </div>
            <div className="rolagem min-h-0 flex-1 overflow-auto bg-ink/5 p-3">
              {foto ? <img src={foto.url} alt={`Imagem do relatório ${titulo}`} className="mx-auto w-full max-w-[900px] rounded-xl shadow-lg" />
                : <div className="grid h-full min-h-[200px] place-items-center text-center text-[13px] font-bold text-ink/55">
                    {erro ? <p role="alert" className="max-w-[320px]">{erro}</p> : <span className="flex items-center gap-3"><LoaderCircle className="animate-spin text-brand" /> Gerando a imagem…</span>}
                  </div>}
            </div>
            <div className="flex flex-wrap items-center gap-3 px-5 py-4">
              {titulo !== "Painel de Ações" && (
                <label className="flex cursor-pointer items-center gap-2 text-[13px] font-bold text-ink/65">
                  <input type="checkbox" className="h-4 w-4 accent-[#701627]" checked={completas} onChange={e => setCompletas(e.target.checked)} /> Listas completas
                </label>
              )}
              <button className="btn btn-vinho ml-auto w-full sm:w-auto" disabled={!foto} onClick={baixar}><Download size={18} /> Baixar imagem</button>
            </div>
          </div>
        </div>, document.body)}
    </>
  );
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

async function fotografar(titulo: string, filtros: string, completas: boolean): Promise<Blob> {
  const alvo = document.getElementById("relatorio-conteudo");
  if (!alvo) throw new Error("sem relatório");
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
