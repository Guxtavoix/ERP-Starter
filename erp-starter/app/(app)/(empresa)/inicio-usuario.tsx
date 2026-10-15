import type { SupabaseClient } from "@supabase/supabase-js";
import { hojeBrasil } from "@/lib/format";
import { STATUS_ABERTOS } from "@/lib/tipos";
import { PageHeader } from "@/components/page-header";
import { KanbanPedidos, type CardPedido, type ColunaKanban } from "./kanban-pedidos";

type Linha = {
  id: number;
  numero_pedido: number;
  data_entrega: string | null;
  data_criacao: string;
  observacoes: string | null;
  clientes: { nome_razao_social: string } | null;
  itens_pedido: { quantidade: number; itens: { nome: string | null; unidade: string | null } | null }[];
};

// Soma dias a uma data "YYYY-MM-DD" sem depender do fuso do servidor.
function somarDias(iso: string, dias: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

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
  const hoje = hojeBrasil();
  const amanha = somarDias(hoje, 1);
  const diaSemana = new Date(`${hoje}T12:00:00Z`).getUTCDay(); // 0 = domingo
  const fimSemana = somarDias(hoje, (7 - diaSemana) % 7); // até domingo
  const [ano, mes] = hoje.split("-").map(Number);
  const fimMes = new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10);
  const limite = fimSemana > fimMes ? fimSemana : fimMes;

  const { data } = await supabase
    .from("pedidos")
    .select(
      "id, numero_pedido, data_entrega, data_criacao, observacoes, clientes(nome_razao_social), itens_pedido(quantidade, itens(nome, unidade))"
    )
    .eq("empresa_id", empresaId)
    .in("status", STATUS_ABERTOS)
    .or(`data_entrega.lte.${limite},data_entrega.is.null`)
    .order("data_entrega", { ascending: true, nullsFirst: true });

  const pedidos: CardPedido[] = ((data ?? []) as unknown as Linha[]).map((p) => {
    const entrega = p.data_entrega ?? p.data_criacao.slice(0, 10);
    return {
      id: p.id,
      numero: p.numero_pedido,
      cliente: p.clientes?.nome_razao_social ?? "—",
      entrega,
      atrasado: entrega < hoje,
      observacoes: p.observacoes,
      itens: p.itens_pedido.map((i) => ({
        nome: i.itens?.nome ?? "Produto",
        quantidade: Number(i.quantidade),
        unidade: i.itens?.unidade ?? null,
      })),
    };
  });

  // Cada pedido aparece em uma única coluna; atrasados ficam em "Hoje".
  const colunas: ColunaKanban[] = [
    { titulo: "Pedidos de hoje", descricao: "Inclui atrasados", pedidos: pedidos.filter((p) => p.entrega <= hoje) },
    { titulo: "Pedidos de amanhã", descricao: "Entrega amanhã", pedidos: pedidos.filter((p) => p.entrega === amanha) },
    {
      titulo: "Pedidos desta semana",
      descricao: "Até domingo",
      pedidos: pedidos.filter((p) => p.entrega > amanha && p.entrega <= fimSemana),
    },
    {
      titulo: "Pedidos deste mês",
      descricao: "Restante do mês",
      pedidos: pedidos.filter((p) => p.entrega > amanha && p.entrega > fimSemana && p.entrega <= fimMes),
    },
  ];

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
