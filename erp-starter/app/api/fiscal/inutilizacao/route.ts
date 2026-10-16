import { NextResponse } from "next/server";
import { contextoFiscal, MSG_PLANO_NFE } from "@/lib/fiscal/contexto";
import { ErroEvento, inutilizarNumeros } from "@/lib/fiscal/nfe/eventos";

export const runtime = "nodejs";

// Inutiliza uma faixa de números de NF-e já pulados (modo "sefaz" envia; "simulacao" não envia).
export async function POST(request: Request) {
  const ctx = await contextoFiscal();
  if ("erro" in ctx) return NextResponse.json({ error: ctx.erro }, { status: ctx.status });

  const corpo = await request.json().catch(() => null);
  if (corpo?.modo === "sefaz" && !ctx.podeEnviarSefaz) {
    return NextResponse.json({ error: MSG_PLANO_NFE }, { status: 403 });
  }
  try {
    const inutilizacao = await inutilizarNumeros(ctx.supabase, {
      empresaId: ctx.empresa.id,
      serie: Number(corpo?.serie),
      numeroInicial: Number(corpo?.numeroInicial),
      numeroFinal: Number(corpo?.numeroFinal),
      justificativa: String(corpo?.justificativa ?? ""),
      modo: corpo?.modo === "sefaz" ? "sefaz" : "simulacao",
    });
    return NextResponse.json({ inutilizacao });
  } catch (e) {
    const status = e instanceof ErroEvento ? 400 : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Erro inesperado." }, { status });
  }
}
