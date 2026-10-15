import { createHash, sign } from "node:crypto";
import type { CertificadoA1 } from "@/lib/fiscal/certificado";
import { NS_NFE } from "./xml-nfe";

// Assinatura XMLDSig "enveloped" exigida na NF-e (Manual de Orientação do Contribuinte):
// RSA-SHA1, canonicalização C14N (sem comentários), digest SHA1 do grupo infNFe,
// KeyInfo com o certificado X.509 do emitente.
//
// O XML gerado por xml-nfe.ts já está na forma canônica (sem espaços entre tags, sem tags
// vazias auto-fechadas, escapes mínimos), então a C14N do infNFe é o próprio texto do elemento
// com a declaração de namespace herdada do <NFe> — é isso que entra no digest.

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

export function assinarNfe(xmlNfe: string, idInfNFe: string, certificado: CertificadoA1) {
  const inicio = xmlNfe.indexOf("<infNFe ");
  const fim = xmlNfe.indexOf("</infNFe>") + "</infNFe>".length;
  if (inicio < 0 || fim < inicio) throw new Error("XML da NF-e sem o grupo infNFe.");
  const infNFe = xmlNfe.slice(inicio, fim);

  // C14N do subconjunto: o elemento recebe o namespace herdado como primeiro atributo
  const infNFeCanonico = infNFe.replace("<infNFe ", `<infNFe xmlns="${NS_NFE}" `);
  const digest = createHash("sha1").update(infNFeCanonico, "utf8").digest("base64");

  const signedInfoInterno = conteudoSignedInfo(idInfNFe, digest);
  const signedInfoCanonico = `<SignedInfo xmlns="${NS_DSIG}">${signedInfoInterno}</SignedInfo>`;
  const valorAssinatura = sign("sha1", Buffer.from(signedInfoCanonico, "utf8"), certificado.chavePem).toString("base64");

  const assinatura =
    `<Signature xmlns="${NS_DSIG}">` +
    `<SignedInfo>${signedInfoInterno}</SignedInfo>` +
    `<SignatureValue>${valorAssinatura}</SignatureValue>` +
    `<KeyInfo><X509Data><X509Certificate>${corpoCertificado(certificado.certificadoPem)}</X509Certificate></X509Data></KeyInfo>` +
    "</Signature>";

  return {
    xml: xmlNfe.replace("</infNFe></NFe>", `</infNFe>${assinatura}</NFe>`),
    digest, // vai no protocolo de autorização (digVal)
  };
}
