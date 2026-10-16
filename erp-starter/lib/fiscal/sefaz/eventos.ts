import "server-only";
import { randomInt } from "node:crypto";
import type { CertificadoA1 } from "@/lib/fiscal/certificado";
import { dataHoraBrasilia } from "@/lib/fiscal/nfe/formato";
import { chamarSefaz, lerTag } from "./cliente";
import { urlServico, type Ambiente } from "./webservices";

// Envio de eventos (NFeRecepcaoEvento4) e de inutilização (NFeInutilizacao4), reais e simulados.

const NS = "http://www.portalfiscal.inf.br/nfe";

export type RetornoSefaz = {
  situacao: "registrado" | "rejeitado";
  cStat: string;
  xMotivo: string;
  protocolo: string | null;
  dataRegistro: string | null;
  retorno: string; // retEvento / retInutNFe, para montar o documento final
  xmlRetorno: string;
};

const comNamespace = (xml: string, tag: string) =>
  xml.includes("xmlns=") ? xml : xml.replace(`<${tag}`, `<${tag} xmlns="${NS}"`);

// 135 = registrado e vinculado à NF-e; 136 = registrado sem vínculo; 155 = cancelamento fora de prazo homologado
const EVENTO_OK = ["135", "136", "155"];

export function interpretarRetornoEvento(xml: string): RetornoSefaz {
  const retEvento = xml.match(/<retEvento[\s\S]*?<\/retEvento>/)?.[0];
  if (!retEvento) {
    // lote inteiro rejeitado (ex.: 2xx de schema/certificado)
    return {
      situacao: "rejeitado",
      cStat: lerTag(xml, "cStat") ?? "",
      xMotivo: lerTag(xml, "xMotivo") ?? "",
      protocolo: null,
      dataRegistro: null,
      retorno: "",
      xmlRetorno: xml,
    };
  }
  const cStat = lerTag(retEvento, "cStat") ?? "";
  return {
    situacao: EVENTO_OK.includes(cStat) ? "registrado" : "rejeitado",
    cStat,
    xMotivo: lerTag(retEvento, "xMotivo") ?? "",
    protocolo: lerTag(retEvento, "nProt"),
    dataRegistro: lerTag(retEvento, "dhRegEvento"),
    retorno: comNamespace(retEvento, "retEvento"),
    xmlRetorno: xml,
  };
}

// 102 = inutilização de número homologada
export function interpretarRetornoInutilizacao(xml: string): RetornoSefaz {
  const ret = xml.match(/<retInutNFe[\s\S]*?<\/retInutNFe>/)?.[0] ?? xml;
  const cStat = lerTag(ret, "cStat") ?? "";
  return {
    situacao: cStat === "102" ? "registrado" : "rejeitado",
    cStat,
    xMotivo: lerTag(ret, "xMotivo") ?? "",
    protocolo: lerTag(ret, "nProt"),
    dataRegistro: lerTag(ret, "dhRecbto"),
    retorno: comNamespace(ret, "retInutNFe"),
    xmlRetorno: xml,
  };
}

export async function enviarEvento(o: { uf: string; ambiente: Ambiente; certificado: CertificadoA1; lote: string }) {
  const r = await chamarSefaz({
    url: urlServico(o.uf, o.ambiente, "NFeRecepcaoEvento4"),
    servico: "NFeRecepcaoEvento4",
    xml: o.lote,
    certificado: o.certificado,
  });
  return interpretarRetornoEvento(r.xml);
}

export async function enviarInutilizacao(o: { uf: string; ambiente: Ambiente; certificado: CertificadoA1; xml: string }) {
  const r = await chamarSefaz({
    url: urlServico(o.uf, o.ambiente, "NFeInutilizacao4"),
    servico: "NFeInutilizacao4",
    xml: o.xml,
    certificado: o.certificado,
  });
  return interpretarRetornoInutilizacao(r.xml);
}

// ---------- Simulação (mesmo formato da SEFAZ, marcada como simulação) ----------
const protocoloSimulado = () => "9" + String(randomInt(0, 1e9)).padStart(9, "0") + String(randomInt(0, 1e5)).padStart(5, "0");

export function simularEvento(o: { ambiente: number; chave: string; tpEvento: string; sequencia: number; descricao: string }): RetornoSefaz {
  const protocolo = protocoloSimulado();
  const agora = dataHoraBrasilia(new Date());
  const xMotivo = "Evento registrado e vinculado a NF-e (SIMULACAO - SEM VALOR FISCAL)";
  const retorno =
    `<retEvento xmlns="${NS}" versao="1.00"><infEvento>` +
    `<tpAmb>${o.ambiente}</tpAmb><verAplic>ERP-STARTER-SIMULACAO</verAplic><cOrgao>41</cOrgao>` +
    `<cStat>135</cStat><xMotivo>${xMotivo}</xMotivo><chNFe>${o.chave}</chNFe>` +
    `<tpEvento>${o.tpEvento}</tpEvento><xEvento>${o.descricao}</xEvento><nSeqEvento>${o.sequencia}</nSeqEvento>` +
    `<dhRegEvento>${agora}</dhRegEvento><nProt>${protocolo}</nProt></infEvento></retEvento>`;
  return { situacao: "registrado", cStat: "135", xMotivo, protocolo, dataRegistro: agora, retorno, xmlRetorno: retorno };
}

export function simularInutilizacao(o: {
  ambiente: number;
  ano: string;
  cnpj: string;
  serie: number;
  numeroInicial: number;
  numeroFinal: number;
}): RetornoSefaz {
  const protocolo = protocoloSimulado();
  const agora = dataHoraBrasilia(new Date());
  const xMotivo = "Inutilizacao de numero homologado (SIMULACAO - SEM VALOR FISCAL)";
  const retorno =
    `<retInutNFe xmlns="${NS}" versao="4.00"><infInut>` +
    `<tpAmb>${o.ambiente}</tpAmb><verAplic>ERP-STARTER-SIMULACAO</verAplic><cStat>102</cStat><xMotivo>${xMotivo}</xMotivo>` +
    `<cUF>41</cUF><ano>${o.ano}</ano><CNPJ>${o.cnpj}</CNPJ><mod>55</mod><serie>${o.serie}</serie>` +
    `<nNFIni>${o.numeroInicial}</nNFIni><nNFFin>${o.numeroFinal}</nNFFin><dhRecbto>${agora}</dhRecbto><nProt>${protocolo}</nProt>` +
    `</infInut></retInutNFe>`;
  return { situacao: "registrado", cStat: "102", xMotivo, protocolo, dataRegistro: agora, retorno, xmlRetorno: retorno };
}
