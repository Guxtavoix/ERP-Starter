import "server-only";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import forge from "node-forge";
import type { CertificadoA1 } from "./certificado";
import { MARCA } from "@/lib/marca";

// Certificado autoassinado usado SOMENTE no modo simulação, quando a empresa ainda não tem A1.
// Serve para exercitar a assinatura digital; não é aceito pela SEFAZ e não tem valor jurídico.

const cache = new Map<string, CertificadoA1>();

export function certificadoDeTeste(cnpj: string, razaoSocial: string): CertificadoA1 {
  const existente = cache.get(cnpj);
  if (existente) return existente;

  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const chavePem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  const publicaPem = publicKey.export({ type: "spki", format: "pem" }).toString();

  const cert = forge.pki.createCertificate();
  cert.publicKey = forge.pki.publicKeyFromPem(publicaPem);
  cert.serialNumber = "01" + randomBytes(8).toString("hex");
  cert.validity.notBefore = new Date(Date.now() - 60_000);
  cert.validity.notAfter = new Date(Date.now() + 365 * 86_400_000);
  const titular = `${razaoSocial.slice(0, 40)} - TESTE SEM VALOR:${cnpj}`;
  const atributos = [{ name: "commonName", value: titular }, { name: "countryName", value: "BR" }];
  cert.setSubject(atributos);
  cert.setIssuer([{ name: "commonName", value: `${MARCA} - Certificado de Teste` }, { name: "countryName", value: "BR" }]);
  cert.sign(forge.pki.privateKeyFromPem(chavePem), forge.md.sha256.create());

  const certificado: CertificadoA1 = {
    chavePem,
    certificadoPem: forge.pki.certificateToPem(cert),
    cadeiaPem: [],
    titular,
    cnpj,
    emissor: `${MARCA} - Certificado de Teste`,
    numeroSerie: cert.serialNumber,
    validoDe: cert.validity.notBefore,
    validoAte: cert.validity.notAfter,
  };
  cache.set(cnpj, certificado);
  return certificado;
}
