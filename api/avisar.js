/**
 * Envia o aviso "fotos serão apagadas" (Web Push). Quem chama é o agendamento do Supabase
 * (supabase/avisos-fotos.sql). Texto fixo e só para servidores de push conhecidos: quem chamar
 * de fora precisaria já ter o endereço secreto de um aparelho e só conseguiria mandar este aviso.
 * Variável de ambiente na Vercel: VAPID_PRIVATE_KEY.
 */
import { createECDH } from "node:crypto";
import { sendNotification } from "web-push";

const PUBLICA = "BInYqbbQ5vf2W-dwxWfN4O-WHSzaI8lp2XQAnGTWqP6EbHVxXRJEe_x2w7qvjBFAkM7O3z4w0Pt1fd1Lal1PQ2o";
const SERVIDORES = /(\.googleapis\.com|\.google\.com|\.push\.apple\.com|\.mozilla\.com|\.notify\.windows\.com)$/;
const AVISO = JSON.stringify({
  titulo: "Fotos serão apagadas em breve",
  corpo: "Em cerca de 1 hora há foto da Galeria sendo apagada. Abra o app e salve no celular.",
});

const valido = a => {
  try {
    const u = new URL(a.endpoint);
    return u.protocol === "https:" && SERVIDORES.test(u.hostname) && typeof a.p256dh === "string" && typeof a.auth === "string";
  } catch { return false; }
};

/** A chave configurada é o par da chave pública do app? (não revela nada da chave) */
const confere = chave => {
  try { const e = createECDH("prime256v1"); e.setPrivateKey(chave, "base64url"); return e.getPublicKey("base64url") === PUBLICA; }
  catch { return false; }
};

export default async function handler(req, res) {
  const chave = process.env.VAPID_PRIVATE_KEY?.trim();
  if (req.method === "GET") return res.status(200).json({ pronto: Boolean(chave) && confere(chave) });
  if (req.method !== "POST") return res.status(405).end();
  if (!chave) return res.status(503).json({ erro: "VAPID_PRIVATE_KEY não configurada" });
  const vapidDetails = { subject: "https://dia-da-seguranca-ativa.vercel.app", publicKey: PUBLICA, privateKey: chave };

  const avisos = (Array.isArray(req.body?.avisos) ? req.body.avisos : []).slice(0, 500).filter(valido);
  const r = await Promise.allSettled(avisos.map(a =>
    sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, AVISO, { TTL: 3000, urgency: "high", vapidDetails })));
  r.forEach(x => x.status === "rejected" && console.warn("push recusado:", x.reason?.statusCode ?? x.reason?.message));
  const enviados = r.filter(x => x.status === "fulfilled").length;
  return res.status(200).json({ enviados, falhas: r.length - enviados });
}
