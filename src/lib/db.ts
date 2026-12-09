import { openDB, type DBSchema } from "idb";
import type { Reg } from "./types";

/** Foto da Galeria; `local` é onde foi tirada (fotos antigas não têm). */
export interface FotoGuardada { id: string; blob: Blob; nome: string; local?: { lat: number; lon: number; label: string; prec: number } }

interface Schema extends DBSchema {
  regs: { key: string; value: Reg };
  fotos: { key: string; value: FotoGuardada };
  kv: { key: string; value: unknown };
}

/** Abre o IndexedDB com limite de tempo; em aba privada/armazenamento bloqueado cai para memória (sem travar o app). */
const db = Promise.race([
  openDB<Schema>("dsa-cgb", 1, {
    upgrade(d) {
      d.createObjectStore("regs", { keyPath: "id" });
      d.createObjectStore("fotos", { keyPath: "id" });
      d.createObjectStore("kv");
    },
  }),
  new Promise<null>(ok => setTimeout(() => ok(null), 3500)),
]).catch(() => null);

const memRegs = new Map<string, Reg>();
const memFotos = new Map<string, FotoGuardada>();
const memKv = new Map<string, unknown>();

export const regsLocais = async () => { const d = await db; try { return d ? await d.getAll("regs") : [...memRegs.values()]; } catch { return [...memRegs.values()]; } };
export const salvarReg = async (r: Reg) => { memRegs.set(r.id, r); const d = await db; try { await d?.put("regs", r); } catch { /* memória */ } };
export const apagarReg = async (id: string) => { memRegs.delete(id); const d = await db; try { await d?.delete("regs", id); } catch { /* memória */ } };
export const salvarFoto = async (id: string, blob: Blob, nome: string, local?: FotoGuardada["local"]) => { const f = { id, blob, nome, ...(local ? { local: { lat: local.lat, lon: local.lon, label: local.label, prec: local.prec } } : {}) }; memFotos.set(id, f); const d = await db; try { await d?.put("fotos", f); } catch { /* memória */ } window.dispatchEvent(new Event("dsa-fotos")); };
export const lerFoto = async (id: string) => { const d = await db; try { return (await d?.get("fotos", id)) ?? memFotos.get(id); } catch { return memFotos.get(id); } };
/** Todas as fotos guardadas no aparelho (Galeria). */
export const listarFotos = async () => { const d = await db; try { return d ? await d.getAll("fotos") : [...memFotos.values()]; } catch { return [...memFotos.values()]; } };
export const apagarFoto = async (id: string) => { memFotos.delete(id); const d = await db; try { await d?.delete("fotos", id); } catch { /* memória */ } };
export const kvGet = async <T,>(k: string) => { const d = await db; try { return ((d ? await d.get("kv", k) : undefined) ?? memKv.get(k)) as T | undefined; } catch { return memKv.get(k) as T | undefined; } };
export const kvSet = async (k: string, v: unknown) => { memKv.set(k, v); const d = await db; try { await d?.put("kv", v, k); } catch { /* memória */ } };
