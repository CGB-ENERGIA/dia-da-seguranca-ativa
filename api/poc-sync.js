/**
 * Importa as observações do POC como ações POC no Dia da Segurança Ativa. Roda todo dia à meia-noite (vercel.json)
 * e vale só o que o POC entrega: observações APROVADAS, feitas numa QUARTA-FEIRA e registradas no MESMO dia.
 * Só entram colaboradores do cadastro do programa. Não duplica (cada observação tem identificador próprio).
 * Variável de ambiente na Vercel: CRON_SECRET (o segredo; a Vercel o envia sozinha no agendamento).
 * Supabase do POC: função dsa_poc_observacoes · Supabase do DSA: função dsa_importar_poc (supabase/poc-*.sql).
 */
import { createHash } from "node:crypto";
import equipes from "./_equipes.js";

const POC = "https://uqjabgsxzeekxznybhns.supabase.co", POC_CHAVE = "sb_publishable_S46mlMmyrBC9YcWHILsxVA_lbAn8pW1"; // chave pública do POC
const DSA = process.env.VITE_SUPABASE_URL?.replace(/\/$/, "") || "https://sqylnmadgqykzwdjxsfy.supabase.co";
const DSA_CHAVE = process.env.VITE_SUPABASE_ANON_KEY || "";
const DESDE = "2026-12-16"; // a regra automática vale a partir desta quarta; antes disso o POC veio por planilha
const TZ = "America/Fortaleza";

const chave = s => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
const porChave = new Map(equipes.map(p => [chave(p), p]));
const porBaseNum = new Map();
for (const p of equipes) { const m = p.match(/^MA-([A-Z]{3})-[A-Z](\d{3})M$/); if (m) porBaseNum.set(m[1] + m[2], [...(porBaseNum.get(m[1] + m[2]) ?? []), p]); }
/** Mesma padronização do cadastro usada nas importações por planilha (scripts/prefixo.ts). */
function prefixo(bruto) {
  const u = chave(bruto);
  if (porChave.has(u)) return porChave.get(u);
  const achar = k => porChave.get(k) ?? porChave.get("MA" + k);
  const c0 = u.replace(/MA$/, "").replace(/^MA(?=[A-Z]{3})/, "");
  const variantes = new Set([c0, c0.replace(/T$/, "M"), c0 + "M", c0.replace(/T$/, "") + "M", c0.replace(/([A-Z])(\d{2})(M?)$/, "$10$2$3")]);
  for (const v of variantes) { const r = achar(v); if (r) return r; }
  for (const v of variantes) {
    const m = v.match(/^([A-Z]{3})(\d{3})M?$/);
    if (!m) continue;
    const cand = porBaseNum.get(m[1] + m[2]) ?? [];
    if (cand.length === 1) return cand[0];
    if (cand.length > 1) return bruto.trim().toUpperCase();
  }
  const f = u.replace(/MA$/, "").replace(/^MA(?=[A-Z]{3})/, "").match(/^([A-Z]{3})([A-Z]\d{3})[MT]$/);
  return f ? `MA-${f[1]}-${f[2]}M` : bruto.trim().toUpperCase();
}

const uuid = s => { const h = createHash("sha1").update(s).digest("hex"); return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; };
const hojeLocal = () => new Date().toLocaleDateString("sv-SE", { timeZone: TZ });
const somaDias = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

async function json(url, opcoes, rotulo) {
  const r = await fetch(url, opcoes);
  if (!r.ok) throw new Error(`${rotulo}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

export default async function handler(req, res) {
  const segredo = process.env.CRON_SECRET?.trim();
  if (!segredo) return res.status(503).json({ erro: "CRON_SECRET não configurado" });
  if (req.headers.authorization !== `Bearer ${segredo}`) return res.status(401).json({ erro: "não autorizado" });
  if (!DSA_CHAVE) return res.status(503).json({ erro: "VITE_SUPABASE_ANON_KEY não disponível na função" });

  try {
    const ate = /^\d{4}-\d{2}-\d{2}$/.test(req.query?.ate ?? "") ? req.query.ate : hojeLocal();
    const de = /^\d{4}-\d{2}-\d{2}$/.test(req.query?.de ?? "") ? req.query.de : somaDias(ate, -10); // aprovações tardias entram nas rodadas seguintes
    const janela = { de: de < DESDE ? DESDE : de, ate };

    // observações do POC (aprovadas, quarta-feira, registradas no mesmo dia)
    const lidas = [];
    for (let from = 0; ; from += 1000) {
      const lote = await json(`${POC}/rest/v1/rpc/dsa_poc_observacoes`, {
        method: "POST",
        headers: { apikey: POC_CHAVE, Authorization: `Bearer ${POC_CHAVE}`, "Content-Type": "application/json", Range: `${from}-${from + 999}` },
        body: JSON.stringify({ p_token: segredo, p_de: janela.de, p_ate: janela.ate }),
      }, "POC");
      lidas.push(...lote);
      if (lote.length < 1000) break;
    }

    // colaboradores do cadastro do programa
    const H = { apikey: DSA_CHAVE, Authorization: `Bearer ${DSA_CHAVE}` };
    const cad = new Set((await json(`${DSA}/rest/v1/dsa_colaboradores?select=chapa&limit=5000`, { headers: H }, "cadastro")).map(c => Number(c.chapa)));
    const cfg = await json(`${DSA}/rest/v1/dsa_config?chave=eq.edicoes&select=valor`, { headers: H }, "config");
    for (const k of Object.keys(cfg[0]?.valor?.colabs ?? {})) cad.add(Number(k));
    if (!cad.size) throw new Error("cadastro de colaboradores veio vazio");

    const linhas = [], fora = new Set();
    for (const o of lidas) {
      const chapa = Number(o.matricula), equipe = String(o.equipe ?? "").trim();
      if (!chapa || !equipe) continue;
      if (!cad.has(chapa)) { fora.add(chapa); continue; }
      const [data, hora] = new Date(o.observada_em).toLocaleString("sv-SE", { timeZone: TZ, hour12: false }).split(" ");
      linhas.push({ id: uuid(`poc|${o.id}`), chapa, equipe: prefixo(equipe), data, hora: hora.slice(0, 5) });
    }

    let inseridas = 0;
    for (let i = 0; i < linhas.length; i += 500) {
      inseridas += Number(await json(`${DSA}/rest/v1/rpc/dsa_importar_poc`, {
        method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify({ p_token: segredo, p_linhas: linhas.slice(i, i + 500) }),
      }, "gravação"));
    }
    return res.status(200).json({ janela, lidasNoPoc: lidas.length, doCadastro: linhas.length, novasNoSistema: inseridas, foraDoCadastro: fora.size });
  } catch (e) {
    console.error("poc-sync:", e.message);
    return res.status(502).json({ erro: String(e.message).slice(0, 300) });
  }
}
