"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronDown, Inbox, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { createClient } from "@/lib/supabase/client";
import { formatarDataSimples, formatarMoeda, formatarNumero } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export type CardPedido = {
  id: number;
  numero: number;
  cliente: string;
  valor: number;
  entrega: string;
  atrasado: boolean;
  observacoes: string | null;
  itens: { nome: string; quantidade: number; unidade: string | null }[];
};

export type ColunaKanban = { titulo: string; descricao: string; pedidos: CardPedido[] };

function Card({ pedido, mostrarValor }: { pedido: CardPedido; mostrarValor: boolean }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [finalizando, setFinalizando] = useState(false);

  async function finalizar() {
    setFinalizando(true);
    const { error } = await createClient().rpc("finalizar_pedido", { p_pedido_id: pedido.id });
    setFinalizando(false);
    if (error) {
      toast.error("Não foi possível finalizar o pedido.", { description: error.message });
      return;
    }
    toast.success(`Pedido #${pedido.numero} finalizado.`);
    router.refresh();
  }

  return (
    <li className="rounded-xl border bg-card shadow-xs transition-shadow hover:shadow-sm">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{pedido.cliente}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
            #{pedido.numero}
            {pedido.atrasado && (
              <Badge variant="destructive" className="py-0">
                Atrasado · {formatarDataSimples(pedido.entrega)}
              </Badge>
            )}
          </p>
        </div>
        {mostrarValor && (
          <span className="shrink-0 text-sm font-medium tabular-nums">{formatarMoeda(pedido.valor)}</span>
        )}
        <ChevronDown
          className={cn("size-4 shrink-0 text-muted-foreground transition-transform", aberto && "rotate-180")}
        />
      </button>

      {aberto && (
        <div className="space-y-3 border-t px-3 pt-2.5 pb-3 animate-in fade-in-0 slide-in-from-top-1">
          <ul className="space-y-1.5">
            {pedido.itens.map((item, i) => (
              <li key={i} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate">{item.nome}</span>
                <span className="shrink-0 font-medium tabular-nums">
                  {formatarNumero(item.quantidade)} {item.unidade}
                </span>
              </li>
            ))}
          </ul>
          {pedido.observacoes && (
            <p className="rounded-lg bg-muted/60 px-2.5 py-1.5 text-xs text-muted-foreground">{pedido.observacoes}</p>
          )}
          <Button size="sm" className="w-full" onClick={finalizar} disabled={finalizando}>
            {finalizando ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
            Finalizar pedido
          </Button>
        </div>
      )}
    </li>
  );
}

// mostrarValores: kanban dos admins, com o valor de cada pedido e o total de venda da coluna.
export function KanbanPedidos({ colunas, mostrarValores = false }: { colunas: ColunaKanban[]; mostrarValores?: boolean }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {colunas.map((coluna) => (
        <section key={coluna.titulo} className="flex min-h-48 flex-col rounded-2xl bg-muted/50 p-3">
          <header className="mb-3 flex items-center justify-between gap-2 px-1">
            <div>
              <h2 className="text-sm font-semibold">{coluna.titulo}</h2>
              <p className="text-xs text-muted-foreground">{coluna.descricao}</p>
              {mostrarValores && (
                <p className="mt-1 text-base font-semibold tracking-tight tabular-nums">
                  {formatarMoeda(coluna.pedidos.reduce((t, p) => t + p.valor, 0))}
                </p>
              )}
            </div>
            <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-background px-2 text-xs font-semibold tabular-nums shadow-xs">
              {coluna.pedidos.length}
            </span>
          </header>

          {coluna.pedidos.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-1.5 py-8 text-center text-muted-foreground">
              <Inbox className="size-5" />
              <p className="text-xs">Nenhum pedido</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {coluna.pedidos.map((p) => (
                <Card key={p.id} pedido={p} mostrarValor={mostrarValores} />
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
