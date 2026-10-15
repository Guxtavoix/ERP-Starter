import "server-only";
import type { CertificadoA1 } from "@/lib/fiscal/certificado";
import { chamarSefaz, lerTag, ErroSefaz } from "./cliente";
import { urlServico, type Ambiente } from "./webservices";

// Envio da NF-e para autorização e consultas de resultado (NF-e 4.00).

const NS = "http://www.portalfiscal.inf.br/nfe";

export type SituacaoNfe = "autorizada" | "denegada" | "rejeitada";

// 100 = autorizado; 150 = autorizado fora de prazo; 110/301/302/303 = uso denegado
export function situacaoPorCStat(cStat: string): SituacaoNfe {
  if (cStat === "100" || cStat === "150") return "autorizada";
  if (["110", "301", "302", "303"].includes(cStat)) return "denegada";
  return "rejeitada";
}

export type ResultadoProtocolo = {
  tipo: "protocolo";
  situacao: SituacaoNfe;
  cStat: string;
  xMotivo: string;
  protocolo: string | null;
  dataRecebimento: string | null;
  protNFe: string; // XML do protocolo, para montar o nfeProc
  xmlRetorno: string;
};

export type ResultadoEnvio =
  | ResultadoProtocolo
  | { tipo: "pendente"; recibo: string; cStat: string; xMotivo: string; xmlRetorno: string }
  | { tipo: "lote-rejeitado"; cStat: string; xMotivo: string; xmlRetorno: string };

function extrairProtocolo(xmlRetorno: string): ResultadoProtocolo | null {
  const protNFe = xmlRetorno.match(/<protNFe[\s\S]*?<\/protNFe>/)?.[0];
  if (!protNFe) return null;
  const cStat = lerTag(protNFe, "cStat") ?? "";
  return {
    tipo: "protocolo",
    situacao: situacaoPorCStat(cStat),
    cStat,
    xMotivo: lerTag(protNFe, "xMotivo") ?? "",
    protocolo: lerTag(protNFe, "nProt"),
    dataRecebimento: lerTag(protNFe, "dhRecbto"),
    // garante o namespace no protNFe ao inseri-lo no nfeProc
    protNFe: protNFe.includes("xmlns=") ? protNFe : protNFe.replace("<protNFe", `<protNFe xmlns="${NS}"`),
    xmlRetorno,
  };
}

// Corpo da resposta SOAP sem o envelope (o que guardamos como "xml_retorno")
const corpoResposta = (xml: string) => xml.match(/<(ret\w+)[\s\S]*<\/\1>/)?.[0] ?? xml;

export async function enviarNfe(opcoes: {
  uf: string;
  ambiente: Ambiente;
  certificado: CertificadoA1;
  xmlNfeAssinado: string; // <NFe ...>...</NFe>
}): Promise<ResultadoEnvio> {
  const idLote = String(Date.now()).slice(-15);
  const nfe = opcoes.xmlNfeAssinado.replace(/^<\?xml[^>]*>/, "");
  const xml = `<enviNFe xmlns="${NS}" versao="4.00"><idLote>${idLote}</idLote><indSinc>1</indSinc>${nfe}</enviNFe>`;

  const resposta = await chamarSefaz({
    url: urlServico(opcoes.uf, opcoes.ambiente, "NFeAutorizacao4"),
    servico: "NFeAutorizacao4",
    xml,
    certificado: opcoes.certificado,
    timeoutMs: 60_000,
  });
  return interpretarRetornoAutorizacao(resposta.xml);
}

// Interpreta o retorno do NFeAutorizacao4 (retEnviNFe)
export function interpretarRetornoAutorizacao(xmlResposta: string): ResultadoEnvio {
  const retorno = corpoResposta(xmlResposta);
  const cStat = lerTag(retorno, "cStat") ?? "";
  const xMotivo = lerTag(retorno, "xMotivo") ?? "";

  // 104 = lote processado (síncrono): o protocolo da nota vem junto
  if (cStat === "104") {
    const protocolo = extrairProtocolo(retorno);
    if (!protocolo) throw new ErroSefaz("Lote processado, mas a SEFAZ não devolveu o protocolo da nota.");
    return protocolo;
  }
  // 103 = lote recebido (assíncrono): consultar depois pelo recibo
  if (cStat === "103") {
    const recibo = lerTag(retorno, "nRec");
    if (!recibo) throw new ErroSefaz("Lote recebido sem número de recibo.");
    return { tipo: "pendente", recibo, cStat, xMotivo, xmlRetorno: retorno };
  }
  // Qualquer outro código: o lote inteiro foi rejeitado (ex.: schema, certificado, emissor)
  return { tipo: "lote-rejeitado", cStat, xMotivo, xmlRetorno: retorno };
}

// Resultado de um lote assíncrono (NFeRetAutorizacao4)
export async function consultarRecibo(opcoes: {
  uf: string;
  ambiente: Ambiente;
  certificado: CertificadoA1;
  recibo: string;
}): Promise<ResultadoEnvio> {
  const xml = `<consReciNFe xmlns="${NS}" versao="4.00"><tpAmb>${opcoes.ambiente}</tpAmb><nRec>${opcoes.recibo}</nRec></consReciNFe>`;
  const resposta = await chamarSefaz({
    url: urlServico(opcoes.uf, opcoes.ambiente, "NFeRetAutorizacao4"),
    servico: "NFeRetAutorizacao4",
    xml,
    certificado: opcoes.certificado,
  });
  const retorno = corpoResposta(resposta.xml);
  const cStat = lerTag(retorno, "cStat") ?? "";
  const xMotivo = lerTag(retorno, "xMotivo") ?? "";
  if (cStat === "105") return { tipo: "pendente", recibo: opcoes.recibo, cStat, xMotivo, xmlRetorno: retorno }; // em processamento
  const protocolo = extrairProtocolo(retorno);
  return protocolo ?? { tipo: "lote-rejeitado", cStat, xMotivo, xmlRetorno: retorno };
}

// Situação atual da NF-e pela chave (NFeConsultaProtocolo4)
export async function consultarPorChave(opcoes: {
  uf: string;
  ambiente: Ambiente;
  certificado: CertificadoA1;
  chave: string;
}): Promise<ResultadoEnvio> {
  const xml =
    `<consSitNFe xmlns="${NS}" versao="4.00"><tpAmb>${opcoes.ambiente}</tpAmb>` +
    `<xServ>CONSULTAR</xServ><chNFe>${opcoes.chave}</chNFe></consSitNFe>`;
  const resposta = await chamarSefaz({
    url: urlServico(opcoes.uf, opcoes.ambiente, "NFeConsultaProtocolo4"),
    servico: "NFeConsultaProtocolo4",
    xml,
    certificado: opcoes.certificado,
  });
  const retorno = corpoResposta(resposta.xml);
  const protocolo = extrairProtocolo(retorno);
  if (protocolo) return protocolo;
  return { tipo: "lote-rejeitado", cStat: lerTag(retorno, "cStat") ?? "", xMotivo: lerTag(retorno, "xMotivo") ?? "", xmlRetorno: retorno };
}

// Monta o nfeProc oficial (NF-e assinada + protocolo devolvido pela SEFAZ)
export function montarNfeProc(xmlNfeAssinado: string, protNFe: string) {
  const nfe = xmlNfeAssinado.replace(/^<\?xml[^>]*>/, "");
  return `<?xml version="1.0" encoding="UTF-8"?><nfeProc xmlns="${NS}" versao="4.00">${nfe}${protNFe}</nfeProc>`;
}
