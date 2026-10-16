import { notFound } from "next/navigation";
import { getSessao } from "@/lib/sessao-server";
import { PageHeader } from "@/components/page-header";
import { FiscalPainel, type DadosFiscais } from "./fiscal-painel";

export const metadata = { title: "Fiscal" };

// Dias até a data informada (negativo = já passou). Calculado a cada requisição.
function diasAte(iso: string) {
  return Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
}

export default async function FiscalPage() {
  const { supabase, sessao } = await getSessao();
  if (!sessao || sessao.papel === "usuario_comum") notFound();
  if (!sessao.empresaId) notFound();

  const [empresa, certificado, consultas, notas, inutilizacoes] = await Promise.all([
    supabase
      .from("empresas")
      .select("id, razao_social, nome_fantasia, cnpj, estado, ambiente_nfe, serie_nfe, proxima_nfe, proxima_nfe_homologacao")
      .eq("id", sessao.empresaId)
      .single(),
    supabase.from("empresa_certificados").select("*").eq("empresa_id", sessao.empresaId).maybeSingle(),
    supabase
      .from("sefaz_consultas")
      .select("id, servico, ambiente, sucesso, c_stat, x_motivo, tempo_ms, criado_em")
      .eq("empresa_id", sessao.empresaId)
      .order("criado_em", { ascending: false })
      .limit(8),
    supabase
      .from("notas_fiscais")
      .select("id, numero, serie, simulacao, status, valor_total, criado_em, pedidos(numero_pedido, clientes(nome_razao_social)), nfe_eventos(id, tipo, sequencia, status, simulacao)")
      .eq("empresa_id", sessao.empresaId)
      .order("criado_em", { ascending: false })
      .limit(20),
    supabase
      .from("nfe_inutilizacoes")
      .select("id, serie, numero_inicial, numero_final, justificativa, status, c_stat, x_motivo, protocolo, simulacao, criado_em")
      .eq("empresa_id", sessao.empresaId)
      .order("criado_em", { ascending: false })
      .limit(10),
  ]);

  if (!empresa.data) notFound();

  const dados: DadosFiscais = {
    empresa: empresa.data,
    certificado: certificado.data && {
      ...certificado.data,
      dias_restantes: diasAte(certificado.data.valido_ate),
    },
    consultas: consultas.data ?? [],
    notas: (notas.data ?? []) as unknown as DadosFiscais["notas"],
    inutilizacoes: inutilizacoes.data ?? [],
  };

  return (
    <>
      <PageHeader
        titulo="Fiscal · NF-e"
        descricao={`Integração com a SEFAZ para emissão de notas de ${empresa.data.nome_fantasia || empresa.data.razao_social}.`}
      />
      <FiscalPainel dados={dados} />
    </>
  );
}
