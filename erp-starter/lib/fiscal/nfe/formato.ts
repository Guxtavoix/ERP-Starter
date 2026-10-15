// Formatação dos valores no padrão do leiaute da NF-e 4.00.

// Texto: a SEFAZ só aceita caracteres do Latin-1, sem espaços no início/fim nem espaços duplos
// (tipo TString do schema). Aspas "inteligentes", travessões e emojis são convertidos ou removidos.
export function texto(valor: string | null | undefined, maximo?: number) {
  let t = (valor ?? "")
    .normalize("NFC")
    .replace(/[‘’´`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/[^\x20-\xFF]/g, " ") // fora do Latin-1 (inclui quebras de linha)
    .replace(/\s+/g, " ")
    .trim();
  if (maximo && t.length > maximo) t = t.slice(0, maximo).trim();
  return t;
}

// Escapa para conteúdo de elemento XML. Apenas & < > — assim o documento já sai na forma
// canônica (C14N), que é a usada no cálculo da assinatura digital.
export function escapar(valor: string) {
  return valor.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Elemento simples; omite o elemento quando o valor é vazio (campos opcionais).
export function tag(nome: string, valor: string | number | null | undefined) {
  if (valor === null || valor === undefined || valor === "") return "";
  return `<${nome}>${escapar(String(valor))}</${nome}>`;
}

export function grupo(nome: string, conteudo: string, atributos = "") {
  return `<${nome}${atributos}>${conteudo}</${nome}>`;
}

export const somenteDigitos = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "");

// Arredondamento comercial em centavos (evita 0.1 + 0.2 = 0.30000000000000004)
export const arredondar = (valor: number, casas = 2) => {
  const fator = 10 ** casas;
  return Math.round((valor + Number.EPSILON) * fator) / fator;
};

export const dec = (valor: number, casas = 2) => arredondar(valor, casas).toFixed(casas);

// Data/hora no formato AAAA-MM-DDThh:mm:ss-03:00 (horário de Brasília, sem horário de verão desde 2019)
export function dataHoraBrasilia(data: Date) {
  const local = new Date(data.getTime() - 3 * 60 * 60 * 1000);
  return local.toISOString().slice(0, 19) + "-03:00";
}
