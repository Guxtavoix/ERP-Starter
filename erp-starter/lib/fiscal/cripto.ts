import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Cifragem AES-256-GCM dos dados sensíveis do módulo fiscal (certificado A1 + senha).
// A chave (32 bytes em base64) fica só no servidor: FISCAL_CHAVE_CRIPTOGRAFIA.
// Formato: [versão 1 byte][IV 12 bytes][tag 16 bytes][conteúdo cifrado]

const VERSAO = 1;

function chave() {
  const base64 = process.env.FISCAL_CHAVE_CRIPTOGRAFIA;
  if (!base64) throw new Error("FISCAL_CHAVE_CRIPTOGRAFIA não configurada no servidor.");
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length !== 32) throw new Error("FISCAL_CHAVE_CRIPTOGRAFIA deve ter 32 bytes (base64).");
  return bytes;
}

export function cifrar(dados: Buffer): Buffer {
  const iv = randomBytes(12);
  const cifra = createCipheriv("aes-256-gcm", chave(), iv);
  const conteudo = Buffer.concat([cifra.update(dados), cifra.final()]);
  return Buffer.concat([Buffer.from([VERSAO]), iv, cifra.getAuthTag(), conteudo]);
}

export function decifrar(blob: Buffer): Buffer {
  if (blob[0] !== VERSAO) throw new Error("Formato de arquivo cifrado desconhecido.");
  const iv = blob.subarray(1, 13);
  const tag = blob.subarray(13, 29);
  const decifra = createDecipheriv("aes-256-gcm", chave(), iv);
  decifra.setAuthTag(tag);
  return Buffer.concat([decifra.update(blob.subarray(29)), decifra.final()]);
}
