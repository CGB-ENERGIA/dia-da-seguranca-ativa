/**
 * Colaboradores e Equipes em imagem vertical para WhatsApp (1080×1920, 9:16): em vez de fotografar a tela, desenha
 * páginas próprias com letra grande, dividindo as listas em quantas páginas forem necessárias.
 */
export const LARGURA = 1080, ALTURA = 1920;
const M = 44, TOPO = 244, BASE = ALTURA - 92, W = LARGURA - M * 2;

export interface Item { nome: string; valor: number; extra?: string }
export interface Cabecalho { titulo: string; filtros: string; escuro: boolean }

export interface DadosColaboradores {
  aderencia: number; total: number;
  comAcao: { nome: string; sub: string; acoes: number; aderencia: number }[];
  semAcao: string[];
}
export interface DadosEquipes {
  taxa: number; visitas: number; visitadas: number; ativas: number; porBase: Item[];
  mais: { p: string; n: number; sub: string }[];
  nao: { p: string; sub: string }[];
}

const CORES = {
  escuro: { fundo: "#12090b", cartao: "#1f1215", linha: "#33222a", texto: "#f5ecee", suave: "#a8949a", marca: "#f2b9c4", barra: "#c9556f", trilho: "#2e1d22" },
  claro: { fundo: "#f6f1f0", cartao: "#ffffff", linha: "#e8dcde", texto: "#231619", suave: "#7d696e", marca: "#701627", barra: "#8e2137", trilho: "#efe5e7" },
};
const AMBAR = "#f2b134", VERDE = "#8fae3f";

type Peso = 500 | 600 | 700 | 800;
const fonte = (peso: Peso, px: number) => `${peso} ${px}px "Manrope Variable", system-ui, sans-serif`;
const pct = (v: number) => `${Math.round(v * 100)}%`;

class Pagina {
  tela = document.createElement("canvas");
  g: CanvasRenderingContext2D;
  c: typeof CORES.escuro;
  y = TOPO;
  constructor(escuro: boolean) {
    this.tela.width = LARGURA; this.tela.height = ALTURA;
    this.g = this.tela.getContext("2d")!;
    this.c = escuro ? CORES.escuro : CORES.claro;
    this.caixa(0, 0, LARGURA, ALTURA, 0, this.c.fundo);
  }
  caixa(x: number, y: number, w: number, h: number, r: number, cor: string) {
    const g = this.g;
    g.fillStyle = cor; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
  }
  /** Texto com corte em "…" quando passa da largura. */
  texto(t: string, x: number, y: number, px: number, peso: Peso, cor: string, max = W, alinhar: CanvasTextAlign = "left") {
    const g = this.g;
    g.font = fonte(peso, px); g.fillStyle = cor; g.textAlign = alinhar; g.textBaseline = "alphabetic";
    let s = t;
    if (g.measureText(s).width > max) {
      while (s.length > 1 && g.measureText(`${s}…`).width > max) s = s.slice(0, -1);
      s = `${s.trimEnd()}…`;
    }
    g.fillText(s, x, y);
    return g.measureText(s).width;
  }
  barra(x: number, y: number, w: number, h: number, frac: number, cor = this.c.barra) {
    this.caixa(x, y, w, h, h / 2, this.c.trilho);
    if (frac > 0) this.caixa(x, y, Math.max(h, w * Math.min(1, frac)), h, h / 2, cor);
  }
  anel(cx: number, cy: number, r: number, frac: number) {
    const g = this.g;
    g.lineWidth = r * 0.22; g.lineCap = "round";
    g.strokeStyle = "rgba(128,128,128,.22)"; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    if (frac > 0) { g.strokeStyle = AMBAR; g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, frac)); g.stroke(); }
  }
  /** Cartão com título; devolve o y onde começa o conteúdo. */
  secao(titulo: string, altura: number, sub = "") {
    const y = this.y;
    this.caixa(M, y, W, altura, 32, this.c.cartao);
    const w = this.texto(titulo, M + 32, y + 60, 36, 800, this.c.marca);
    if (sub) this.texto(sub, M + 32 + w + 16, y + 60, 24, 600, this.c.suave, W - w - 80);
    this.y += altura + 24;
    return y + 92;
  }
  barras(itens: Item[], y: number, passo: number, total = 0) {
    const max = Math.max(1, ...itens.map(i => i.valor));
    itens.forEach((i, k) => {
      const cy = y + k * passo + passo / 2;
      this.texto(i.nome, M + 32, cy + 10, 28, 700, this.c.texto, 270);
      this.barra(M + 320, cy - 10, total ? 440 : 540, 20, i.valor / max);
      this.texto(String(i.valor), total ? M + 860 : M + W - 32, cy + 11, 32, 800, this.c.marca, 100, "right");
      if (total) this.texto(pct(i.valor / total), M + W - 32, cy + 10, 26, 700, this.c.suave, 100, "right");
    });
  }
}

async function montar(cab: Cabecalho, paginas: Pagina[]): Promise<Blob[]> {
  const logo = await new Promise<HTMLImageElement | null>(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = `${import.meta.env.BASE_URL}logo-cgb-branco.png`; });
  const agora = new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  return Promise.all(paginas.map((p, i) => {
    p.caixa(0, 0, LARGURA, 216, 0, "#4a0f1d");
    let x = M;
    if (logo) { const h = 54, w = (logo.width / logo.height) * h; p.g.drawImage(logo, x, 38, w, h); x += w + 26; }
    p.texto("Dia da Segurança Ativa", x, 77, 32, 700, "rgba(255,255,255,.75)", LARGURA - x - M);
    p.texto(cab.titulo, M, 150, 52, 800, "#fff");
    p.texto(cab.filtros, M, 192, 26, 600, AMBAR);
    p.texto(`Gerado em ${agora} · CGB Energia`, M, ALTURA - 36, 24, 600, p.c.suave);
    if (paginas.length > 1) p.texto(`${i + 1} de ${paginas.length}`, LARGURA - M, ALTURA - 36, 28, 800, p.c.marca, 160, "right");
    return new Promise<Blob>((ok, falha) => p.tela.toBlob(b => (b ? ok(b) : falha(new Error("imagem vazia"))), "image/png"));
  }));
}

const fontes = () => Promise.all([500, 600, 700, 800].map(p => document.fonts.load(fonte(p as Peso, 30)))).catch(() => {});

/** Lista em colunas, quebrando em páginas. `desenha` recebe o canto de cada célula. */
function emColunas<T>(
  paginas: Pagina[], atual: Pagina, escuro: boolean, titulo: string, sub: string, itens: T[], colunas: number, passo: number,
  desenha: (p: Pagina, item: T, x: number, y: number, w: number) => void,
): Pagina {
  let p = atual, i = 0;
  while (i < itens.length) {
    let cabem = Math.floor((BASE - p.y - 92 - 20) / passo);
    if (cabem < 3) { p = new Pagina(escuro); paginas.push(p); cabem = Math.floor((BASE - p.y - 92 - 20) / passo); }
    const fatia = itens.slice(i, i + cabem * colunas);
    const linhas = Math.ceil(fatia.length / colunas); // preenche de cima para baixo, coluna a coluna
    const y0 = p.secao(i ? `${titulo} (cont.)` : titulo, 92 + linhas * passo + 20, i ? "" : sub);
    const vao = 28, w = (W - 56 - vao * (colunas - 1)) / colunas;
    fatia.forEach((item, k) => desenha(p, item, M + 28 + Math.floor(k / linhas) * (w + vao), y0 + (k % linhas) * passo, w));
    i += fatia.length;
  }
  return p;
}

export async function imagensColaboradores(cab: Cabecalho, d: DadosColaboradores, completas: boolean): Promise<Blob[]> {
  await fontes();
  let p = new Pagina(cab.escuro);
  const paginas = [p], c = p.c;

  const w3 = (W - 32) / 3;
  d.comAcao.slice(0, 3).forEach((x, i) => {
    const px = M + i * (w3 + 16);
    p.caixa(px, p.y, w3, 250, 30, i === 0 ? "#5c1424" : c.cartao);
    p.texto(`${i + 1}º`, px + 26, p.y + 80, 68, 800, i === 0 ? AMBAR : c.marca);
    p.texto(x.nome, px + 26, p.y + 132, 32, 800, i === 0 ? "#fff" : c.texto, w3 - 40);
    p.texto(x.sub, px + 26, p.y + 164, 20, 600, i === 0 ? "rgba(255,255,255,.65)" : c.suave, w3 - 40);
    const n = p.texto(String(x.acoes), px + 26, p.y + 228, 54, 800, i === 0 ? "#fff" : c.marca);
    p.texto("ações", px + 38 + n, p.y + 228, 24, 700, i === 0 ? "rgba(255,255,255,.65)" : c.suave);
  });
  if (d.comAcao.length) p.y += 274;

  p.caixa(M, p.y, W, 210, 32, c.cartao);
  p.anel(M + 130, p.y + 105, 70, d.aderencia);
  p.texto(pct(d.aderencia), M + 130, p.y + 118, 38, 800, c.marca, 120, "center");
  p.texto("Aderência à meta", M + 240, p.y + 96, 34, 800, c.marca, 360);
  p.texto(`${d.total} observadores`, M + 240, p.y + 138, 26, 600, c.suave, 360);
  p.texto(String(d.semAcao.length), M + W - 36, p.y + 118, 80, 800, c.marca, 200, "right");
  p.texto("sem nenhuma ação", M + W - 36, p.y + 160, 24, 700, c.suave, 300, "right");
  p.y += 234;

  const max = Math.max(1, ...d.comAcao.map(x => x.acoes));
  const corAd = (v: number) => (v >= 0.8 ? VERDE : v >= 0.4 ? AMBAR : c.barra);
  const comAcao = completas ? d.comAcao : d.comAcao.slice(0, 20);
  p = emColunas(paginas, p, cab.escuro, "Ações por colaborador", "barra na cor da meta", comAcao, 2, 94, (pg, x, px, py, w) => {
    pg.texto(x.nome, px, py + 30, 30, 800, c.texto, w - 90);
    pg.texto(x.sub, px, py + 58, 21, 600, c.suave, w - 90);
    pg.texto(String(x.acoes), px + w, py + 48, 42, 800, c.marca, 80, "right");
    pg.barra(px, py + 70, w, 10, x.acoes / max, corAd(x.aderencia));
  });
  if (completas) emColunas(paginas, p, cab.escuro, "Sem nenhuma ação", `${d.semAcao.length} observadores`, d.semAcao, 3, 52, (pg, nome, px, py, w) => {
    pg.texto(nome, px, py + 34, 28, 700, c.texto, w);
  });
  return montar(cab, paginas);
}

export async function imagensEquipes(cab: Cabecalho, d: DadosEquipes, completas: boolean): Promise<Blob[]> {
  await fontes();
  let p = new Pagina(cab.escuro);
  const paginas = [p], c = p.c;

  p.caixa(M, p.y, W, 300, 36, c.cartao);
  p.anel(M + 170, p.y + 150, 105, d.taxa);
  p.texto(pct(d.taxa), M + 170, p.y + 170, 56, 800, c.marca, 180, "center");
  p.texto("TAXA DE CONTATO", M + 340, p.y + 76, 28, 800, c.suave);
  p.texto(`${d.visitadas} de ${d.ativas}`, M + 340, p.y + 160, 68, 800, c.marca, 600);
  p.texto("equipes visitadas", M + 340, p.y + 198, 28, 600, c.texto);
  p.texto(`${d.visitas} visitas no período`, M + 340, p.y + 250, 28, 700, AMBAR, 600);
  p.y += 324;

  if (d.porBase.length) p.barras(d.porBase, p.secao("Visitas por Base", 92 + d.porBase.length * 60 + 20), 60);

  const max = Math.max(1, ...d.mais.map(x => x.n));
  p = emColunas(paginas, p, cab.escuro, "Equipes mais visitadas", `${d.mais.length} equipes`, completas ? d.mais : d.mais.slice(0, 20), 2, 86, (pg, x, px, py, w) => {
    pg.texto(x.p, px, py + 30, 28, 800, c.texto, w - 80);
    pg.texto(x.sub, px, py + 56, 20, 600, c.suave, w - 80);
    pg.texto(String(x.n), px + w, py + 44, 38, 800, c.marca, 70, "right");
    pg.barra(px, py + 66, w, 8, x.n / max);
  });
  if (completas) emColunas(paginas, p, cab.escuro, "Equipes não visitadas", `${d.nao.length} sem visita`, d.nao, 3, 68, (pg, x, px, py, w) => {
    pg.texto(x.p, px, py + 28, 26, 800, c.texto, w);
    pg.texto(x.sub, px, py + 54, 19, 600, c.suave, w);
  });
  return montar(cab, paginas);
}
