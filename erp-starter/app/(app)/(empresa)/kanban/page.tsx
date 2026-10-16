import { redirect } from "next/navigation";
import { getSessao } from "@/lib/sessao-server";
import { formatarMoeda } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { KanbanPedidos } from "../kanban-pedidos";
import { carregarColunasKanban } from "../kanban-dados";

export const metadata = { title: "Kanban" };

// Kanban dos admins: o mesmo do usuário comum, com o valor de venda de cada coluna.
export default async function KanbanPage() {
  const { supabase, sessao } = await getSessao();
  // O usuário comum já tem o kanban na tela inicial.
  if (sessao!.papel === "usuario_comum") redirect("/");

  const colunas = await carregarColunasKanban(supabase, sessao!.empresaId!);
  const total = colunas.reduce((t, c) => t + c.pedidos.reduce((s, p) => s + p.valor, 0), 0);

  return (
    <>
      <PageHeader
        titulo="Kanban de pedidos"
        descricao={`${sessao!.empresaNome ?? ""} · Pedidos abertos por data de entrega · ${formatarMoeda(total)} até o fim do mês`}
      />
      <KanbanPedidos colunas={colunas} mostrarValores />
    </>
  );
}
