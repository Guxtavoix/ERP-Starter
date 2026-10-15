import "server-only";
import type { CertificadoA1 } from "@/lib/fiscal/certificado";
import { chamarSefaz, lerTag, ErroSefaz } from "./cliente";
import { CODIGO_UF, urlServico, type Ambiente } from "./webservices";

export type StatusServico = {
  cStat: string;
  xMotivo: string;
  dhRecbto: string | null;
  tMed: string | null; // tempo médio de resposta informado pela SEFAZ (segundos)
  verAplic: string | null;
  tempoMs: number;
  emOperacao: boolean;
};

// Consulta do status do serviço (NFeStatusServico4). Primeira etapa da integração:
// valida certificado + TLS mútuo + SOAP sem gerar nenhum documento fiscal.
export async function consultarStatusServico(opcoes: {
  uf: string;
  ambiente: Ambiente;
  certificado: CertificadoA1;
}): Promise<StatusServico> {
  const cUF = CODIGO_UF[opcoes.uf];
  if (!cUF) throw new ErroSefaz(`UF ${opcoes.uf} ainda não suportada para NF-e.`);

  const xml =
    '<consStatServ versao="4.00" xmlns="http://www.portalfiscal.inf.br/nfe">' +
    `<tpAmb>${opcoes.ambiente}</tpAmb><cUF>${cUF}</cUF><xServ>STATUS</xServ>` +
    "</consStatServ>";

  const resposta = await chamarSefaz({
    url: urlServico(opcoes.uf, opcoes.ambiente, "NFeStatusServico4"),
    servico: "NFeStatusServico4",
    xml,
    certificado: opcoes.certificado,
  });

  const cStat = lerTag(resposta.xml, "cStat");
  if (!cStat) throw new ErroSefaz("Resposta da SEFAZ sem código de status (cStat).");

  return {
    cStat,
    xMotivo: lerTag(resposta.xml, "xMotivo") ?? "",
    dhRecbto: lerTag(resposta.xml, "dhRecbto"),
    tMed: lerTag(resposta.xml, "tMed"),
    verAplic: lerTag(resposta.xml, "verAplic"),
    tempoMs: resposta.tempoMs,
    emOperacao: cStat === "107", // 107 = Serviço em Operação
  };
}
