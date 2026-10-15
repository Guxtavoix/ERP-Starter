import "server-only";
import forge from "node-forge";

// Leitura do certificado digital A1 (arquivo .pfx/.p12 do e-CNPJ, ICP-Brasil).
// Usa node-forge porque muitos .pfx brasileiros usam algoritmos antigos (RC2/3DES)
// que o OpenSSL 3 do Node não abre mais diretamente.

export type CertificadoA1 = {
  chavePem: string;
  certificadoPem: string;
  cadeiaPem: string[];
  titular: string;
  cnpj: string;
  emissor: string;
  numeroSerie: string;
  validoDe: Date;
  validoAte: Date;
};

export class ErroCertificado extends Error {}

// OID 2.16.76.1.3.3 (CNPJ do titular no e-CNPJ), em DER: 06 05 60 4C 01 03 03
const OID_CNPJ_DER = "\x06\x05\x60\x4c\x01\x03\x03";

function lerCnpj(cert: forge.pki.Certificate, titular: string) {
  // Padrão ICP-Brasil: CN = "RAZAO SOCIAL:00000000000000"
  const doNome = titular.match(/:(\d{14})$/);
  if (doNome) return doNome[1];

  const der = forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes();
  const posicao = der.indexOf(OID_CNPJ_DER);
  if (posicao >= 0) {
    const doAltName = der.slice(posicao, posicao + 64).match(/\d{14}/);
    if (doAltName) return doAltName[0];
  }
  throw new ErroCertificado("Não foi possível identificar o CNPJ no certificado. Use um certificado e-CNPJ A1.");
}

const nomeComum = (atributos: forge.pki.Certificate["subject"]) =>
  String(atributos.getField("CN")?.value ?? "");

export function abrirCertificadoA1(pfx: Buffer, senha: string): CertificadoA1 {
  let p12: forge.pkcs12.Pkcs12Pfx;
  try {
    const asn1 = forge.asn1.fromDer(forge.util.createBuffer(pfx.toString("binary")));
    p12 = forge.pkcs12.pkcs12FromAsn1(asn1, false, senha);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (/MAC|password|Invalid/i.test(msg)) throw new ErroCertificado("Senha do certificado incorreta.");
    throw new ErroCertificado("Arquivo inválido: envie o certificado A1 no formato .pfx ou .p12.");
  }

  const chaves = [
    ...(p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] ?? []),
    ...(p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] ?? []),
  ];
  const chave = chaves[0]?.key as forge.pki.rsa.PrivateKey | undefined;
  if (!chave) throw new ErroCertificado("O arquivo não contém a chave privada do certificado.");

  const certificados = (p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? [])
    .map((b) => b.cert)
    .filter((c): c is forge.pki.Certificate => !!c);

  // Certificado do titular = o que tem a mesma chave pública da chave privada
  const titularCert = certificados.find(
    (c) => (c.publicKey as forge.pki.rsa.PublicKey).n?.equals(chave.n)
  );
  if (!titularCert) throw new ErroCertificado("Certificado do titular não encontrado no arquivo.");

  const titular = nomeComum(titularCert.subject);

  return {
    chavePem: forge.pki.privateKeyToPem(chave),
    certificadoPem: forge.pki.certificateToPem(titularCert),
    cadeiaPem: certificados.filter((c) => c !== titularCert).map((c) => forge.pki.certificateToPem(c)),
    titular,
    cnpj: lerCnpj(titularCert, titular),
    emissor: nomeComum(titularCert.issuer),
    numeroSerie: titularCert.serialNumber,
    validoDe: titularCert.validity.notBefore,
    validoAte: titularCert.validity.notAfter,
  };
}
