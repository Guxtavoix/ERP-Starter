import { createHash, sign } from "node:crypto";
import type { CertificadoA1 } from "@/lib/fiscal/certificado";
import { NS_NFE } from "./xml-nfe";

// Assinatura XMLDSig "enveloped" exigida nos documentos da NF-e (Manual de Orientação do Contribuinte):
// RSA-SHA1, canonicalização C14N (sem comentários), digest SHA1 do elemento assinado,
// KeyInfo com o certificado X.509 do emitente.
//
// Os XMLs gerados pelo sistema já estão na forma canônica (sem espaços entre tags, sem tags
// vazias auto-fechadas, escapes mínimos), então a C14N do elemento é o próprio texto dele
// com a declaração de namespace herdada — é isso que entra no digest.
//
// Elementos assinados: infNFe (nota), infEvento (eventos), infInut (inutilização).
// A <Signature> fica logo depois do elemento, dentro do mesmo pai.

const NS_DSIG = "http://www.w3.org/2000/09/xmldsig#";
const C14N = "http://www.w3.org/TR/2001/REC-xml-c14n-20010315";

function conteudoSignedInfo(referencia: string, digest: string) {
  return (
    `<CanonicalizationMethod Algorithm="${C14N}"></CanonicalizationMethod>` +
    `<SignatureMethod Algorithm="${NS_DSIG}rsa-sha1"></SignatureMethod>` +
    `<Reference URI="#${referencia}">` +
    "<Transforms>" +
    `<Transform Algorithm="${NS_DSIG}enveloped-signature"></Transform>` +
    `<Transform Algorithm="${C14N}"></Transform>` +
    "</Transforms>" +
    `<DigestMethod Algorithm="${NS_DSIG}sha1"></DigestMethod>` +
    `<DigestValue>${digest}</DigestValue>` +
    "</Reference>"
  );
}

const corpoCertificado = (pem: string) => pem.replace(/-----(BEGIN|END) CERTIFICATE-----|\s/g, "");

export function assinarElemento(
  xml: string,
  elemento: "infNFe" | "infEvento" | "infInut",
  id: string,
  certificado: CertificadoA1
) {
  const inicio = xml.indexOf(`<${elemento} `);
  const fechamento = `</${elemento}>`;
  const fim = xml.indexOf(fechamento) + fechamento.length;
  if (inicio < 0 || fim < inicio) throw new Error(`XML sem o grupo ${elemento}.`);
  const trecho = xml.slice(inicio, fim);

  // C14N do subconjunto: o elemento recebe o namespace herdado como primeiro atributo
  const canonico = trecho.replace(`<${elemento} `, `<${elemento} xmlns="${NS_NFE}" `);
  const digest = createHash("sha1").update(canonico, "utf8").digest("base64");

  const signedInfoInterno = conteudoSignedInfo(id, digest);
  const signedInfoCanonico = `<SignedInfo xmlns="${NS_DSIG}">${signedInfoInterno}</SignedInfo>`;
  const valorAssinatura = sign("sha1", Buffer.from(signedInfoCanonico, "utf8"), certificado.chavePem).toString("base64");

  const assinatura =
    `<Signature xmlns="${NS_DSIG}">` +
    `<SignedInfo>${signedInfoInterno}</SignedInfo>` +
    `<SignatureValue>${valorAssinatura}</SignatureValue>` +
    `<KeyInfo><X509Data><X509Certificate>${corpoCertificado(certificado.certificadoPem)}</X509Certificate></X509Data></KeyInfo>` +
    "</Signature>";

  return { xml: xml.slice(0, fim) + assinatura + xml.slice(fim), digest };
}

export function assinarNfe(xmlNfe: string, idInfNFe: string, certificado: CertificadoA1) {
  return assinarElemento(xmlNfe, "infNFe", idInfNFe, certificado);
}
