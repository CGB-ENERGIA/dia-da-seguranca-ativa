/**
 * Galeria temporária: cada foto fica 24 h no aparelho e depois é apagada; falta 1 h → aviso ao observador.
 * Foto de lançamento ainda não enviado NUNCA é apagada (senão o envio perderia a evidência).
 */
import { create } from "zustand";
import { apagarFoto, listarFotos, regsLocais } from "./db";
import { agoraConfiavel } from "./relogio";
import { agendarAvisos } from "./avisos";

export const PRAZO_MS = 24 * 3600_000;
export const AVISO_MS = 3600_000;

/** Momento em que a foto foi tirada, lido do nome (DSA_chapa_equipe_aaaammdd-hhmm[ss][_n].jpg, horário de Fortaleza/Brasília). */
export function tiradaEm(nome: string): number | null {
  const m = nome.match(/_(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})?(?:_\d+)?\.jpg$/i);
  return m ? Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? "00"}-03:00`) : null;
}

/** Quanto falta para apagar (ms). */
export const falta = (nome: string, agora = agoraConfiavel().getTime()) => {
  const t = tiradaEm(nome);
  return t == null ? PRAZO_MS : t + PRAZO_MS - agora;
};

export const textoFalta = (ms: number) =>
  ms >= 3600_000 ? `apaga em ${Math.floor(ms / 3600_000)} h` : `apaga em ${Math.max(1, Math.ceil(ms / 60_000))} min`;

/** versao: muda quando algo é apagado (a Galeria recarrega). vencendo: fotos do observador com menos de 1 h. */
export const useRetencao = create<{ versao: number; vencendo: number; minutos: number }>(() => ({ versao: 0, vencendo: 0, minutos: 0 }));

const AVISADAS = "dsa:fotos-avisadas";
const lerAvisadas = (): string[] => { try { return JSON.parse(localStorage.getItem(AVISADAS) ?? "[]"); } catch { return []; } };

async function notificar(titulo: string, corpo: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return false;
  const opcoes = { body: corpo, tag: "dsa-fotos", icon: `${import.meta.env.BASE_URL}logo-cgb.png` };
  try {
    const sw = await navigator.serviceWorker?.getRegistration(); // no Android a notificação precisa do service worker
    if (sw) await sw.showNotification(titulo, opcoes); else new Notification(titulo, opcoes);
    return true;
  } catch { return false; }
}

export async function verificarRetencao(chapa: number | null) {
  const agora = agoraConfiavel().getTime();
  const [fotos, regs] = await Promise.all([listarFotos(), regsLocais()]);
  const aEnviar = new Set(regs.filter(r => r.sync !== "synced" && r.sync !== "rejected").flatMap(r => r.fotoIds ?? (r.fotoId ? [r.fotoId] : [])));
  let apagadas = 0;
  const horarios: number[] = [];
  const vencendo: { id: string; ms: number }[] = [];
  for (const f of fotos) {
    if (aEnviar.has(f.id)) continue;
    const ms = falta(f.nome, agora);
    if (ms <= 0) { await apagarFoto(f.id); apagadas++; continue; }
    horarios.push(Date.now() + ms - AVISO_MS);
    if (ms <= AVISO_MS && f.nome.startsWith(`DSA_${chapa}_`)) vencendo.push({ id: f.id, ms });
  }
  void agendarAvisos(horarios);
  const minutos = vencendo.length ? Math.max(1, Math.ceil(Math.min(...vencendo.map(v => v.ms)) / 60_000)) : 0;
  useRetencao.setState(s => ({ versao: s.versao + (apagadas ? 1 : 0), vencendo: vencendo.length, minutos }));

  const ja = new Set(lerAvisadas());
  if (vencendo.some(v => !ja.has(v.id))) {
    const ok = await notificar("Fotos serão apagadas em breve", `${vencendo.length} foto(s) da Galeria serão apagadas em até ${minutos} min. Abra o app e salve no celular.`);
    if (ok) try { localStorage.setItem(AVISADAS, JSON.stringify(vencendo.map(v => v.id))); } catch { /* sem storage */ }
  }
}
