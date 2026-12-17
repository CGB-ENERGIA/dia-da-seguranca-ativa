/**
 * Importação semanal de POC (toda quinta): lê a exportação "Banco de Observações" (aba Observações) e gera o SQL
 * para o SQL Editor do Supabase. A exportação pode ser acumulada: o id sai do conteúdo, então nada duplica.
 * Só entra quem está na base de colaboradores do programa (decisão de 04/12/2026).
 *
 *   bun scripts/gerar-sql-poc.ts "C:\caminho\Banco de Observações.xlsx"
 */
import * as XLSX from "xlsx";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { criarNormalizador } from "./prefixo";

const arquivo = process.argv[2];
if (!arquivo) throw new Error("Informe o caminho da planilha");

const norm = criarNormalizador(JSON.parse(readFileSync("data/equipes.json", "utf8")));
const uuid = (s: string) => {
  const h = createHash("sha1").update(s).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const q = (v: string) => `'${v.replace(/'/g, "''")}'`;

const base = process.env.VITE_SUPABASE_URL?.replace(/\/$/, ""), chave_ = process.env.VITE_SUPABASE_ANON_KEY;
if (!base || !chave_) throw new Error("Faltam VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no .env");
const ler = async (u: string) => {
  const r = await fetch(`${base}/rest/v1/${u}`, { headers: { apikey: chave_, Authorization: `Bearer ${chave_}` } });
  if (!r.ok) throw new Error(`Não consegui ler o cadastro: ${r.status}`);
  return (await r.json()) as any[];
};
const cadastro = new Set<number>([
  ...(await ler("dsa_colaboradores?select=chapa&limit=5000")).map(c => Number(c.chapa)),
  ...Object.keys((await ler("dsa_config?chave=eq.edicoes&select=valor"))[0]?.valor?.colabs ?? {}).map(Number),
]);
if (!cadastro.size) throw new Error("Cadastro de colaboradores veio vazio");
const semCadastro = new Set<number>();

const wb = XLSX.readFile(arquivo);
const aba = wb.Sheets["Observações"];
if (!aba) throw new Error("A planilha não tem a aba 'Observações'");
const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(aba, { defval: "" });

const vistas = new Set<string>(), vezes = new Map<string, number>(), fora: Record<string, number> = {};
const linhas: string[] = [], datas: string[] = [];
for (const r of rows) {
  const m = String(r["Data da observação"]).match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/);
  const chapa = Number(r["Matrícula"]), equipe = String(r["Equipe"]).trim(), status = String(r["Status"]).trim();
  const motivo = !m ? "sem data" : !chapa ? "sem matrícula" : !equipe ? "sem equipe" : status !== "Aprovado" ? `status ${status || "vazio"}` : "";
  const inteira = JSON.stringify(r);
  const repetida = vistas.has(inteira);
  vistas.add(inteira);
  if (motivo || repetida) { const k = motivo || "linha idêntica repetida"; fora[k] = (fora[k] ?? 0) + 1; continue; }
  if (!cadastro.has(chapa)) { semCadastro.add(chapa); fora["fora do cadastro"] = (fora["fora do cadastro"] ?? 0) + 1; continue; }
  const data = `${m![3]}-${m![2]}-${m![1]}`, hora = `${m![4]}:${m![5]}`;
  const chave = `poc|${data}|${hora}|${chapa}|${equipe.toUpperCase()}`;
  const n = vezes.get(chave) ?? 0;
  vezes.set(chave, n + 1);
  datas.push(data);
  linhas.push(`(${q(uuid(`${chave}|${n}`))}, ${chapa}, ${q(norm(equipe).prefixo)}, 'POC', ${q(data)}, ${q(hora)})`);
}
if (!linhas.length) throw new Error(`Nenhuma observação para importar: ${JSON.stringify(fora)}`);
datas.sort();
const de = datas[0], ate = datas.at(-1)!;

mkdirSync("supabase/historico", { recursive: true });
const saida = `supabase/historico/poc-ate-${ate}.sql`;
writeFileSync(saida,
  `-- POC de ${de} a ${ate}: ${linhas.length} observações. Pode rodar de novo: não duplica.
insert into public.dsa_registros (id, chapa, equipe, acao, data, hora) values
${linhas.join(",\n")}
on conflict (id) do nothing;

select count(*) as poc_no_periodo from public.dsa_registros where acao = 'POC' and data between '${de}' and '${ate}';
`);
console.log(`${saida}\nobservações: ${linhas.length} · período ${de} a ${ate} · fora: ${JSON.stringify(fora)}`);
if (semCadastro.size) console.log(`matrículas fora do cadastro (${semCadastro.size}): ${[...semCadastro].sort((a, b) => a - b).join(", ")}`);
