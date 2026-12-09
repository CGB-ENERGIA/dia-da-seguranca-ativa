/** DSA_<chapa>_<equipe>_<aaaammdd>-<hhmm[ss]>[_n].jpg → equipe, dia, hora e o instante da foto. */
export const dadosDe = (nome: string) => {
  const m = nome.match(/^DSA_\d+_(.+)_(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{0,2})(?:_\d+)?\.jpg$/i);
  if (!m) return { ordem: "", dia: "", hora: "", equipe: "", quando: null as Date | null };
  const dia = `${m[2]}-${m[3]}-${m[4]}`;
  return {
    equipe: m[1] === "FOTO" ? "" : m[1], dia, hora: `${m[5]}:${m[6]}`, ordem: `${m[2]}${m[3]}${m[4]}${m[5]}${m[6]}${m[7]}`,
    quando: new Date(`${dia}T${m[5]}:${m[6]}:${m[7].padEnd(2, "0")}-03:00`), // horário de Fortaleza (sem horário de verão)
  };
};
