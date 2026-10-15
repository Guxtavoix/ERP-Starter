import { randomInt } from "node:crypto";
import { dataHoraBrasilia } from "./formato";
import { NS_NFE } from "./xml-nfe";

// "SEFAZ simulada": devolve um protocolo de autorização no mesmo formato da SEFAZ real
// (protNFe) e monta o nfeProc. Usado enquanto a empresa não tem certificado A1.
// O motivo deixa explícito que é simulação; o número de protocolo começa com 9.

export function autorizarSimulado(opcoes: { xmlAssinado: string; chave: string; digest: string; ambiente: number }) {
  const agora = new Date();
  const protocolo = "9" + String(randomInt(0, 1e9)).padStart(9, "0") + String(randomInt(0, 1e5)).padStart(5, "0");
  const xMotivo = "Autorizado o uso da NF-e (SIMULACAO - SEM VALOR FISCAL)";

  const protNFe =
    '<protNFe versao="4.00"><infProt>' +
    `<tpAmb>${opcoes.ambiente}</tpAmb>` +
    "<verAplic>ERP-STARTER-SIMULACAO</verAplic>" +
    `<chNFe>${opcoes.chave}</chNFe>` +
    `<dhRecbto>${dataHoraBrasilia(agora)}</dhRecbto>` +
    `<nProt>${protocolo}</nProt>` +
    `<digVal>${opcoes.digest}</digVal>` +
    "<cStat>100</cStat>" +
    `<xMotivo>${xMotivo}</xMotivo>` +
    "</infProt></protNFe>";

  const nfeSemDeclaracao = opcoes.xmlAssinado.replace(/^<\?xml[^>]*>/, "");
  return {
    cStat: "100",
    xMotivo,
    protocolo,
    dataAutorizacao: agora,
    xmlProtocolado:
      '<?xml version="1.0" encoding="UTF-8"?>' +
      `<nfeProc xmlns="${NS_NFE}" versao="4.00">${nfeSemDeclaracao}${protNFe}</nfeProc>`,
  };
}
