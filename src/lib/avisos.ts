/**
 * Aviso com o app fechado: o aparelho se inscreve no Web Push e informa ao servidor só os horários
 * (1 h antes de cada foto vencer). Banco: supabase/avisos-fotos.sql · envio: api/avisar.js.
 */
const BASE = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, "");
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const VAPID = "BInYqbbQ5vf2W-dwxWfN4O-WHSzaI8lp2XQAnGTWqP6EbHVxXRJEe_x2w7qvjBFAkM7O3z4w0Pt1fd1Lal1PQ2o";
const ENVIADOS = "dsa:avisos-agendados";

/** Informa os horários dos próximos avisos deste aparelho. Falhou (sem sinal)? A próxima checagem tenta de novo. */
export async function agendarAvisos(horarios: number[]) {
  if (!BASE || !KEY || typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    const sw = await navigator.serviceWorker?.getRegistration();
    if (!sw?.pushManager) return; // iPhone só com o app na tela inicial
    const inscricao = (await sw.pushManager.getSubscription())
      ?? (await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: VAPID }));
    const { endpoint, keys } = inscricao.toJSON();
    if (!endpoint || !keys) return;
    // arredonda para o minuto: várias fotos seguidas viram um aviso só
    const lista = [...new Set(horarios.map(h => Math.floor(h / 60_000) * 60_000))].sort().slice(0, 200);
    const marca = `${endpoint}|${lista.filter(h => h > Date.now()).join(",")}`;
    if (localStorage.getItem(ENVIADOS) === marca) return;
    const res = await fetch(`${BASE}/rest/v1/rpc/dsa_agendar_avisos`, {
      method: "POST",
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth, p_horarios: lista.map(h => new Date(h).toISOString()) }),
    });
    if (res.ok) localStorage.setItem(ENVIADOS, marca);
  } catch { /* sem push neste aparelho ou sem sinal */ }
}
