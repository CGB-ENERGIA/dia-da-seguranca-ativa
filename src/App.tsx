import { useEffect, useState, type ReactNode } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import Shell from "./components/Shell";
import RegistrarShell from "./components/RegistrarShell";
import Inicio from "./pages/Inicio";
import Foto from "./pages/Foto";
import Galeria from "./pages/Galeria";

import Login from "./pages/Login";
import Painel from "./pages/Painel";
import Colaboradores from "./pages/Colaboradores";
import Equipes from "./pages/Equipes";
import Config from "./pages/Config";
import Insights from "./pages/Insights";
import Banco from "./pages/Banco";
import Usuarios from "./pages/Usuarios";
import AlterarSenha from "./components/AlterarSenha";
import { Card, Vazio } from "./components/ui";
import Lancar from "./pages/Lancar";
import Meus from "./pages/Meus";
import { podeAcessar, useAuth, type Nivel } from "./store/auth";
import { useData } from "./store/data";
import { iniciarSync } from "./lib/sync";

/** Limpa service worker e caches (versão antiga presa no aparelho) e recarrega. */
async function limparERecarregar() {
  try { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); } catch { /* sem SW */ }
  try { for (const k of await caches.keys()) await caches.delete(k); } catch { /* sem cache */ }
  location.reload();
}

function FalhaCarga({ msg }: { msg: string }) {
  useEffect(() => {
    let ja = false;
    try { ja = sessionStorage.getItem("dsa:auto-limpeza") === "1"; sessionStorage.setItem("dsa:auto-limpeza", "1"); } catch { /* */ }
    if (!ja) void limparERecarregar(); // uma tentativa automática por sessão
  }, []);
  return (
    <div className="grid h-full place-items-center bg-canvas p-8 text-center">
      <div className="max-w-[420px]">
        <h1 className="display text-[24px] text-brand">Não foi possível carregar os dados</h1>
        <p className="mt-3 text-[14.5px] font-medium text-ink/60">Pode ser uma versão antiga guardada no aparelho ou conexão instável.</p>
        <button className="btn btn-vinho mt-6 w-full" onClick={() => void limparERecarregar()}>Limpar e recarregar</button>
        {msg && <p className="mt-4 break-words font-mono text-[11px] text-ink/40">{msg}</p>}
      </div>
    </div>
  );
}

function AvisoVersao() {
  const [nova, setNova] = useState(false);
  useEffect(() => {
    const f = () => setNova(true);
    window.addEventListener("dsa-nova-versao", f);
    return () => window.removeEventListener("dsa-nova-versao", f);
  }, []);
  if (!nova) return null;
  return (
    <div className="fixed inset-x-4 bottom-4 z-[70] mx-auto flex max-w-[420px] items-center gap-3 rounded-2xl bg-vinho-950 p-3 pl-5 text-white shadow-2xl">
      <span className="flex-1 text-[13.5px] font-semibold">Nova versão disponível</span>
      <button className="btn btn-vinho !h-10 !px-4 text-[13px]" onClick={() => (window as unknown as { __atualizarApp?: () => void }).__atualizarApp?.()}>Atualizar</button>
      <button className="grid h-10 w-10 place-items-center rounded-xl text-white/60" onClick={() => setNova(false)} aria-label="Depois">✕</button>
    </div>
  );
}

/** Primeiro acesso (ou senha redefinida pelo administrador): bloqueia o uso até definir uma nova senha. */
function TrocaObrigatoria() {
  const trocar = useAuth(s => !!s.perfil?.trocarSenha && !s.perfil?.legado);
  return trocar ? <AlterarSenha obrigatorio onFechar={() => {}} /> : null;
}

function Registrar() {
  const perfil = useAuth(s => s.perfil);
  return perfil ? <RegistrarShell /> : <Login />;
}

function Relatorio() {
  const perfil = useAuth(s => s.perfil);
  return perfil && podeAcessar(perfil.nivel, "consulta") ? <Shell /> : <Login modo="relatorio" />;
}

/** Barra a rota se o nível do usuário não alcança o mínimo (o servidor confere de novo nas ações sensíveis). */
function Exige({ min, children }: { min: Nivel; children: ReactNode }) {
  const nivel = useAuth(s => s.perfil?.nivel);
  return podeAcessar(nivel, min) ? <>{children}</> : <Card><Vazio texto="Seu nível de acesso não permite abrir esta área." /></Card>;
}

export default function App() {
  const perfil = useAuth(s => s.perfil);
  const { pronto, erro, erroMsg, carregar, garantirColab } = useData();

  useEffect(() => { void carregar(); iniciarSync(); }, [carregar]);
  useEffect(() => { if (pronto) (window as unknown as { __dsa_ok: boolean }).__dsa_ok = true; }, [pronto]);
  // quem entrou e não está no cadastro de colaboradores (ex.: analista) ganha um registro local para assinar a foto
  useEffect(() => { if (pronto && perfil) garantirColab(perfil); }, [pronto, perfil, garantirColab]);

  if (erro) return <FalhaCarga msg={erroMsg} />;
  if (!pronto) return <div className="grid h-full place-items-center bg-canvas"><div className="esqueleto h-16 w-64" /></div>;

  return (
    <HashRouter>
      <AvisoVersao />
      <TrocaObrigatoria />
      <Routes>
        <Route index element={<Navigate to="/registrar" replace />} />
        <Route path="registrar" element={<Registrar />}>
          <Route index element={<Inicio />} />
          <Route path="lancar" element={<Lancar />} />
          <Route path="foto" element={<Foto />} />
          <Route path="galeria" element={<Galeria />} />
          <Route path="meus" element={<Meus />} />
        </Route>
        <Route path="relatorio" element={<Relatorio />}>
          <Route index element={<Painel />} />
          <Route path="insights" element={<Insights />} />
          <Route path="banco" element={<Exige min="gestor"><Banco /></Exige>} />
          <Route path="usuarios" element={<Exige min="admin"><Usuarios /></Exige>} />
          <Route path="colaboradores" element={<Colaboradores />} />
          <Route path="equipes" element={<Equipes />} />
          <Route path="metas" element={<Exige min="gestor"><Config modo="metas" /></Exige>} />
          <Route path="config" element={<Exige min="gestor"><Config modo="config" /></Exige>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}
