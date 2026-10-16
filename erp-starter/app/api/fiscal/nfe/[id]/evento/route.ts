import { NextResponse } from "next/server";
import { contextoFiscal } from "@/lib/fiscal/contexto";
import { ErroEvento, registrarEvento } from "@/lib/fiscal/nfe/eventos";

export const runtime = "nodejs";

// Registra um evento na NF-e: tipo "cancelamento" (texto = justificativa) ou "cce" (texto = correção).
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await contextoFiscal();
  if ("erro" in ctx) return NextResponse.json({ error: ctx.erro }, { status: ctx.status });

  const corpo = await request.json().catch(() => null);
  const tipo = corpo?.tipo;
  if (tipo !== "cancelamento" && tipo !== "cce") {
    return NextResponse.json({ error: "Tipo de evento inválido." }, { status: 400 });
  }

  try {
    const evento = await registrarEvento(ctx.supabase, {
      empresaId: ctx.empresa.id,
      notaId: Number(id),
      tipo,
      texto: String(corpo?.texto ?? ""),
    });
    return NextResponse.json({ evento });
  } catch (e) {
    const status = e instanceof ErroEvento ? 400 : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Erro inesperado." }, { status });
  }
}
