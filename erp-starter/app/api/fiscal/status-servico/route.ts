import { NextResponse } from "next/server";
import { contextoFiscal } from "@/lib/fiscal/contexto";
import { carregarCertificadoEmpresa } from "@/lib/fiscal/certificado-empresa";
import { ErroCertificado } from "@/lib/fiscal/certificado";
import { ErroSefaz } from "@/lib/fiscal/sefaz/cliente";
import { consultarStatusServico } from "@/lib/fiscal/sefaz/status-servico";
import { UFS_SUPORTADAS } from "@/lib/fiscal/sefaz/webservices";

// Roda em São Paulo (vercel.json → regions: gru1), perto da SEFAZ e do Supabase.
export const runtime = "nodejs";

// Testa a comunicação com a SEFAZ da UF da empresa (status do serviço) e registra no histórico.
export async function POST() {
  const ctx = await contextoFiscal();
  if ("erro" in ctx) return NextResponse.json({ error: ctx.erro }, { status: ctx.status });

  const { supabase, empresa } = ctx;
  if (!UFS_SUPORTADAS.includes(empresa.estado)) {
    return NextResponse.json(
      { error: `A emissão de NF-e ainda não está disponível para ${empresa.estado}. Por enquanto, apenas PR.` },
      { status: 400 }
    );
  }

  const registro = {
    empresa_id: empresa.id,
    servico: "NFeStatusServico4",
    ambiente: empresa.ambiente_nfe,
    uf: empresa.estado,
  };

  try {
    const certificado = await carregarCertificadoEmpresa(supabase, empresa.id);
    const status = await consultarStatusServico({ uf: empresa.estado, ambiente: empresa.ambiente_nfe, certificado });

    await supabase.from("sefaz_consultas").insert({
      ...registro,
      sucesso: status.emOperacao,
      c_stat: status.cStat,
      x_motivo: status.xMotivo,
      tempo_ms: status.tempoMs,
    });
    return NextResponse.json({ status });
  } catch (e) {
    const mensagem = e instanceof Error ? e.message : "Erro inesperado.";
    await supabase.from("sefaz_consultas").insert({ ...registro, sucesso: false, x_motivo: mensagem });
    const conhecido = e instanceof ErroSefaz || e instanceof ErroCertificado;
    return NextResponse.json({ error: mensagem }, { status: conhecido ? 502 : 500 });
  }
}
