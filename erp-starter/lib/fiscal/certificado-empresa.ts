import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cifrar, decifrar } from "./cripto";
import { abrirCertificadoA1, ErroCertificado, type CertificadoA1 } from "./certificado";

// Guarda e recupera o certificado A1 de uma empresa.
// O .pfx e a senha vão juntos, cifrados, para o Storage (bucket privado "certificados").
// As permissões vêm do RLS: usa o cliente Supabase da sessão de quem está chamando.

const BUCKET = "certificados";
const caminho = (empresaId: string) => `${empresaId}/certificado.enc`;

export async function salvarCertificadoEmpresa(
  supabase: SupabaseClient,
  empresa: { id: string; cnpj: string },
  pfx: Buffer,
  senha: string,
  usuarioId: string
) {
  const cert = abrirCertificadoA1(pfx, senha);

  // A SEFAZ exige que o certificado seja da mesma empresa (raiz do CNPJ = 8 primeiros dígitos)
  if (cert.cnpj.slice(0, 8) !== empresa.cnpj.slice(0, 8)) {
    throw new ErroCertificado(
      `O certificado é do CNPJ ${cert.cnpj}, diferente do CNPJ da empresa (${empresa.cnpj}).`
    );
  }
  if (cert.validoAte.getTime() < Date.now()) {
    throw new ErroCertificado(`Certificado vencido em ${cert.validoAte.toLocaleDateString("pt-BR")}.`);
  }

  const conteudo = cifrar(Buffer.from(JSON.stringify({ pfx: pfx.toString("base64"), senha }), "utf8"));
  const { error: erroUpload } = await supabase.storage
    .from(BUCKET)
    .upload(caminho(empresa.id), conteudo, { upsert: true, contentType: "application/octet-stream" });
  if (erroUpload) throw new Error(`Não foi possível guardar o certificado: ${erroUpload.message}`);

  const metadados = {
    empresa_id: empresa.id,
    arquivo: caminho(empresa.id),
    titular: cert.titular,
    cnpj: cert.cnpj,
    emissor: cert.emissor,
    numero_serie: cert.numeroSerie,
    valido_de: cert.validoDe.toISOString(),
    valido_ate: cert.validoAte.toISOString(),
    atualizado_em: new Date().toISOString(),
    atualizado_por: usuarioId,
  };
  const { error } = await supabase.from("empresa_certificados").upsert(metadados);
  if (error) throw new Error(`Não foi possível registrar o certificado: ${error.message}`);

  return metadados;
}

export async function carregarCertificadoEmpresa(supabase: SupabaseClient, empresaId: string): Promise<CertificadoA1> {
  const { data, error } = await supabase.storage.from(BUCKET).download(caminho(empresaId));
  if (error || !data) throw new ErroCertificado("Nenhum certificado digital cadastrado para esta empresa.");

  const { pfx, senha } = JSON.parse(decifrar(Buffer.from(await data.arrayBuffer())).toString("utf8"));
  return abrirCertificadoA1(Buffer.from(pfx, "base64"), senha);
}
