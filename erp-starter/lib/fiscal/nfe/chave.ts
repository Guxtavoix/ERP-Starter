import { randomInt } from "node:crypto";

// Chave de acesso da NF-e (44 dígitos):
// cUF(2) AAMM(4) CNPJ(14) modelo(2) série(3) número(9) tpEmis(1) cNF(8) cDV(1)

export function digitoModulo11(base: string) {
  let soma = 0;
  let peso = 2;
  for (let i = base.length - 1; i >= 0; i--) {
    soma += Number(base[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

// Código numérico aleatório (cNF). Não pode ser igual ao número da nota.
export function gerarCodigoNumerico(numero: number) {
  let codigo: string;
  do {
    codigo = String(randomInt(0, 100_000_000)).padStart(8, "0");
  } while (Number(codigo) === numero);
  return codigo;
}

export function montarChave(dados: {
  cUF: string;
  dataEmissao: string; // AAAA-MM-DD...
  cnpj: string;
  modelo: string;
  serie: number;
  numero: number;
  tipoEmissao: number;
  codigoNumerico: string;
}) {
  const aamm = dados.dataEmissao.slice(2, 4) + dados.dataEmissao.slice(5, 7);
  const base =
    dados.cUF +
    aamm +
    dados.cnpj.padStart(14, "0") +
    dados.modelo +
    String(dados.serie).padStart(3, "0") +
    String(dados.numero).padStart(9, "0") +
    String(dados.tipoEmissao) +
    dados.codigoNumerico;
  const dv = digitoModulo11(base);
  return { chave: base + dv, digito: dv };
}

export function formatarChave(chave: string) {
  return chave.replace(/(\d{4})(?=\d)/g, "$1 ");
}
