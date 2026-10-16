import { NextResponse } from "next/server";
import { contextoFiscal, MSG_PLANO_NFE } from "@/lib/fiscal/contexto";
import { emitirNfePedido, PendenciasNfe } from "@/lib/fiscal/nfe/emissao";

export const runtime = "nodejs";

// Fatura um pedido (NF-e). acao "verificar" só confere os dados e valida o XML; "emitir" gera a nota.
// modo "sefaz" envia de verdade (ambiente da empresa, exige A1); "simulacao" gera protocolo simulado.
export async function POST(request: Request) {
  const ctx = await contextoFiscal();
  if ("erro" in ctx) return NextResponse.json({ error: ctx.erro }, { status: ctx.status });

  const corpo = await request.json().catch(() => null);
  const pedidoId = Number(corpo?.pedidoId);
  if (!Number.isInteger(pedidoId)) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  if (corpo?.acao !== "verificar" && corpo?.modo === "sefaz" && !ctx.podeEnviarSefaz) {
    return NextResponse.json({ error: MSG_PLANO_NFE }, { status: 403 });
  }

  try {
    const resultado = await emitirNfePedido(ctx.supabase, {
      empresaId: ctx.empresa.id,
      pedidoId,
      formaPagamento: String(corpo?.formaPagamento ?? ""),
      descricaoPagamento: corpo?.descricaoPagamento ?? null,
      somenteVerificar: corpo?.acao === "verificar",
      modo: corpo?.modo === "sefaz" ? "sefaz" : "simulacao",
    });
    return NextResponse.json(resultado);
  } catch (e) {
    if (e instanceof PendenciasNfe) {
      return NextResponse.json({ error: e.message, pendencias: e.pendencias }, { status: 422 });
    }
    return NextResponse.json({ error: e instanceof Error ? e.message : "Erro inesperado." }, { status: 500 });
  }
}
