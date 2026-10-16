import type { SupabaseClient } from "@supabase/supabase-js";
import { PageHeader } from "@/components/page-header";
import { KanbanPedidos } from "./kanban-pedidos";
import { carregarColunasKanban } from "./kanban-dados";

// Tela inicial do usuário comum: pedidos abertos por data de entrega, em 4 colunas.
export async function InicioUsuario({
  supabase,
  empresaId,
  empresaNome,
  usuarioNome,
}: {
  supabase: SupabaseClient;
  empresaId: string;
  empresaNome: string | null;
  usuarioNome: string;
}) {
  const colunas = await carregarColunasKanban(supabase, empresaId);
  const primeiroNome = usuarioNome.split(/[\s@]/)[0];

  return (
    <>
      <PageHeader
        titulo={primeiroNome ? `Olá, ${primeiroNome}` : "Pedidos"}
        descricao={`${empresaNome ?? ""} · Pedidos abertos por data de entrega. Toque em um card para ver os produtos.`}
      />
      <KanbanPedidos colunas={colunas} />
    </>
  );
}
