import "server-only";
import https from "node:https";
import { rootCertificates } from "node:tls";
import { ICP_BRASIL_RAIZ_V10 } from "@/lib/fiscal/icp-brasil";
import type { CertificadoA1 } from "@/lib/fiscal/certificado";
import { OPERACAO, type ServicoNfe } from "./webservices";

// Cliente SOAP 1.2 da SEFAZ com TLS mútuo: o servidor exige o certificado A1 da empresa
// e se identifica com certificado da ICP-Brasil (raiz incluída no projeto).

const CAS_CONFIAVEIS = [...rootCertificates, ICP_BRASIL_RAIZ_V10];
const NS_WSDL = "http://www.portalfiscal.inf.br/nfe/wsdl";

export class ErroSefaz extends Error {}

function envelope(servico: ServicoNfe, xml: string) {
  return (
    '<?xml version="1.0" encoding="utf-8"?>' +
    '<soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope">' +
    `<soap12:Body><nfeDadosMsg xmlns="${NS_WSDL}/${servico}">${xml}</nfeDadosMsg></soap12:Body>` +
    "</soap12:Envelope>"
  );
}

// Lê o conteúdo de uma tag (ignora prefixo de namespace). Retorna a primeira ocorrência.
export function lerTag(xml: string, tag: string) {
  const m = xml.match(new RegExp(`<(?:\\w+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${tag}>`));
  return m ? m[1].trim() : null;
}

function mensagemDeRede(e: NodeJS.ErrnoException) {
  const msg = e.message ?? "";
  if (/alert (bad certificate|certificate unknown|unknown ca)|alert number 4[26]/i.test(msg)) {
    return "A SEFAZ recusou o certificado digital. Confira se é um e-CNPJ A1 válido e dentro da validade.";
  }
  if (/certificate has expired/i.test(msg)) return "Certificado expirado.";
  if (e.code === "ETIMEDOUT" || /timeout/i.test(msg)) return "A SEFAZ não respondeu a tempo. Tente novamente em instantes.";
  if (e.code === "ENOTFOUND" || e.code === "ECONNREFUSED" || e.code === "ECONNRESET") {
    return "Não foi possível conectar à SEFAZ. O serviço pode estar fora do ar.";
  }
  return `Falha na comunicação com a SEFAZ: ${msg.split("\n")[0]}`;
}

export async function chamarSefaz(opcoes: {
  url: string;
  servico: ServicoNfe;
  xml: string;
  certificado: CertificadoA1;
  timeoutMs?: number;
}): Promise<{ xml: string; tempoMs: number }> {
  const corpo = envelope(opcoes.servico, opcoes.xml);
  const inicio = Date.now();

  return new Promise((resolve, reject) => {
    const req = https.request(
      opcoes.url,
      {
        method: "POST",
        key: opcoes.certificado.chavePem,
        cert: [opcoes.certificado.certificadoPem, ...opcoes.certificado.cadeiaPem].join("\n"),
        ca: CAS_CONFIAVEIS,
        minVersion: "TLSv1.2",
        timeout: opcoes.timeoutMs ?? 30_000,
        headers: {
          "Content-Type": `application/soap+xml; charset=utf-8; action="${NS_WSDL}/${opcoes.servico}/${OPERACAO[opcoes.servico]}"`,
          "Content-Length": Buffer.byteLength(corpo),
        },
      },
      (res) => {
        const partes: Buffer[] = [];
        res.on("data", (p) => partes.push(p));
        res.on("end", () => {
          const xml = Buffer.concat(partes).toString("utf8");
          const tempoMs = Date.now() - inicio;
          if (res.statusCode !== 200) {
            const falha = lerTag(xml, "Text") ?? lerTag(xml, "faultstring") ?? xml.slice(0, 200);
            reject(new ErroSefaz(`SEFAZ respondeu HTTP ${res.statusCode}: ${falha}`));
            return;
          }
          resolve({ xml, tempoMs });
        });
      }
    );
    req.on("timeout", () => req.destroy(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" })));
    req.on("error", (e) => reject(new ErroSefaz(mensagemDeRede(e))));
    req.end(corpo);
  });
}
