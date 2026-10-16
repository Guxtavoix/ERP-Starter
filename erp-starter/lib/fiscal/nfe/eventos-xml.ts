import { CODIGO_UF, type Ambiente } from "@/lib/fiscal/sefaz/webservices";
import { CONDICAO_USO_CCE } from "./condicao-cce";
import { dataHoraBrasilia, grupo, somenteDigitos, tag, texto } from "./formato";
import { NS_NFE } from "./xml-nfe";

// XML dos eventos da NF-e (envEvento v1.00) e do pedido de inutilização (inutNFe v4.00).

export type TipoEvento = "cancelamento" | "cce";

export const CODIGO_EVENTO: Record<TipoEvento, string> = { cancelamento: "110111", cce: "110110" };
export const SCHEMA_EVENTO: Record<TipoEvento, string> = {
  cancelamento: "envEventoCancNFe_v1.00.xsd",
  cce: "envCCe_v1.00.xsd",
};

// Limites de texto definidos nos schemas
export const LIMITES = {
  cancelamento: { min: 15, max: 255 },
  cce: { min: 15, max: 1000 },
  inutilizacao: { min: 15, max: 255 },
};

export function montarEvento(d: {
  tipo: TipoEvento;
  ambiente: Ambiente;
  uf: string;
  cnpj: string;
  chave: string;
  sequencia: number;
  texto: string; // justificativa (cancelamento) ou correção (CC-e)
  protocoloNota?: string | null; // obrigatório no cancelamento
  dataEvento: Date;
}) {
  const tpEvento = CODIGO_EVENTO[d.tipo];
  const id = `ID${tpEvento}${d.chave}${String(d.sequencia).padStart(2, "0")}`;

  const detalhe =
    d.tipo === "cancelamento"
      ? tag("descEvento", "Cancelamento") + tag("nProt", d.protocoloNota) + tag("xJust", texto(d.texto, 255))
      : tag("descEvento", "Carta de Correcao") + tag("xCorrecao", texto(d.texto, 1000)) + tag("xCondUso", CONDICAO_USO_CCE);

  const infEvento = grupo(
    "infEvento",
    tag("cOrgao", CODIGO_UF[d.uf]) +
      tag("tpAmb", d.ambiente) +
      tag("CNPJ", somenteDigitos(d.cnpj)) +
      tag("chNFe", d.chave) +
      tag("dhEvento", dataHoraBrasilia(d.dataEvento)) +
      tag("tpEvento", tpEvento) +
      tag("nSeqEvento", d.sequencia) +
      tag("verEvento", "1.00") +
      grupo("detEvento", detalhe, ' versao="1.00"'),
    ` Id="${id}"`
  );

  return { xml: `<evento xmlns="${NS_NFE}" versao="1.00">${infEvento}</evento>`, id };
}

// Lote com um evento assinado, no formato enviado ao webservice NFeRecepcaoEvento4
export function loteEvento(eventoAssinado: string) {
  const idLote = String(Date.now()).slice(-15);
  return `<envEvento xmlns="${NS_NFE}" versao="1.00"><idLote>${idLote}</idLote>${eventoAssinado}</envEvento>`;
}

export function montarInutilizacao(d: {
  ambiente: Ambiente;
  uf: string;
  cnpj: string;
  ano: number; // 2 dígitos
  serie: number;
  numeroInicial: number;
  numeroFinal: number;
  justificativa: string;
}) {
  const cUF = CODIGO_UF[d.uf];
  const ano = String(d.ano % 100).padStart(2, "0");
  const cnpj = somenteDigitos(d.cnpj);
  const id =
    `ID${cUF}${ano}${cnpj}55${String(d.serie).padStart(3, "0")}` +
    `${String(d.numeroInicial).padStart(9, "0")}${String(d.numeroFinal).padStart(9, "0")}`;

  const infInut = grupo(
    "infInut",
    tag("tpAmb", d.ambiente) +
      tag("xServ", "INUTILIZAR") +
      tag("cUF", cUF) +
      tag("ano", ano) +
      tag("CNPJ", cnpj) +
      tag("mod", "55") +
      tag("serie", d.serie) +
      tag("nNFIni", d.numeroInicial) +
      tag("nNFFin", d.numeroFinal) +
      tag("xJust", texto(d.justificativa, 255)),
    ` Id="${id}"`
  );

  return { xml: `<inutNFe xmlns="${NS_NFE}" versao="4.00">${infInut}</inutNFe>`, id };
}

// Documentos finais (com o retorno da SEFAZ), os que devem ser guardados
export const procEvento = (eventoAssinado: string, retEvento: string) =>
  `<?xml version="1.0" encoding="UTF-8"?><procEventoNFe xmlns="${NS_NFE}" versao="1.00">${eventoAssinado}${retEvento}</procEventoNFe>`;

export const procInutilizacao = (inutAssinado: string, retInut: string) =>
  `<?xml version="1.0" encoding="UTF-8"?><ProcInutNFe xmlns="${NS_NFE}" versao="4.00">${inutAssinado}${retInut}</ProcInutNFe>`;
