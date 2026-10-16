import Link from "next/link";
import { ArrowRight, Package, Receipt, ShoppingCart, TrendingUp, Users } from "lucide-react";
import { getSessao } from "@/lib/sessao-server";
import { formatarData, formatarMoeda } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { PedidoStatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InicioUsuario } from "./inicio-usuario";
import { PrimeirosPassos } from "./primeiros-passos";

export const metadata = { title: "Início" };

type PedidoResumo = {
  id: number;
  numero_pedido: number;
  status: string;
  valor_final: number;
  data_criacao: string;
  clientes: { nome_razao_social: string } | null;
};

function inicioDoDia(data: Date) {
  return new Date(data.getFullYear(), data.getMonth(), data.getDate());
}

export default async function InicioPage() {
  const { supabase, sessao } = await getSessao();
  const empresaId = sessao!.empresaId!;

  // Usuário comum vê só o kanban de pedidos; indicadores ficam para os admins.
  if (sessao!.papel === "usuario_comum") {
    return (
      <InicioUsuario
        supabase={supabase}
        empresaId={empresaId}
        empresaNome={sessao!.empresaNome}
        usuarioNome={sessao!.usuarioNome}
      />
    );
  }

  const hoje = inicioDoDia(new Date());
  const inicioMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  const seteDias = new Date(hoje);
  seteDias.setDate(hoje.getDate() - 6);
  const desde = seteDias < inicioMes ? seteDias : inicioMes;

  const [pedidosRes, recentesRes, clientesRes, produtosRes] = await Promise.all([
    supabase
      .from("pedidos")
      .select("valor_final, status, data_criacao")
      .eq("empresa_id", empresaId)
      .gte("data_criacao", desde.toISOString()),
    supabase
      .from("pedidos")
      .select("id, numero_pedido, status, valor_final, data_criacao, clientes(nome_razao_social)")
      .eq("empresa_id", empresaId)
      .order("data_criacao", { ascending: false })
      .limit(5),
    supabase.from("clientes").select("id", { count: "exact", head: true }).eq("empresa_id", empresaId).neq("ativo", false),
    supabase.from("itens").select("id", { count: "exact", head: true }).eq("empresa_id", empresaId).neq("ativo", false),
  ]);

  const validos = (pedidosRes.data ?? []).filter((p) => p.status !== "Cancelado");
  const doMes = validos.filter((p) => new Date(p.data_criacao) >= inicioMes);
  const faturamentoMes = doMes.reduce((t, p) => t + Number(p.valor_final), 0);
  const ticketMedio = doMes.length ? faturamentoMes / doMes.length : 0;

  // Vendas dos últimos 7 dias para o gráfico de barras
  const dias = Array.from({ length: 7 }).map((_, i) => {
    const dia = new Date(seteDias);
    dia.setDate(seteDias.getDate() + i);
    const proximo = new Date(dia);
    proximo.setDate(dia.getDate() + 1);
    const valor = validos
      .filter((p) => {
        const d = new Date(p.data_criacao);
        return d >= dia && d < proximo;
      })
      .reduce((t, p) => t + Number(p.valor_final), 0);
    return { dia, valor };
  });
  const maiorDia = Math.max(...dias.map((d) => d.valor), 1);

  const recentes = (recentesRes.data ?? []) as unknown as PedidoResumo[];
  const nomeMes = hoje.toLocaleDateString("pt-BR", { month: "long" });
  const primeiroNome = sessao!.usuarioNome.split(/[\s@]/)[0];

  const indicadores = [
    { titulo: `Faturamento de ${nomeMes}`, valor: formatarMoeda(faturamentoMes), icone: TrendingUp },
    { titulo: `Pedidos em ${nomeMes}`, valor: String(doMes.length), icone: ShoppingCart },
    { titulo: "Ticket médio", valor: formatarMoeda(ticketMedio), icone: Receipt },
    { titulo: "Clientes ativos", valor: String(clientesRes.count ?? 0), icone: Users },
  ];

  return (
    <>
      <PageHeader
        titulo={primeiroNome ? `Olá, ${primeiroNome}` : "Início"}
        descricao={`${sessao!.empresaNome} · ${hoje.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}`}
      >
        <Link href="/pedidos" className={buttonVariants()}>
          <ShoppingCart />
          Ir para pedidos
        </Link>
      </PageHeader>

      <PrimeirosPassos
        supabase={supabase}
        empresaId={empresaId}
        ehMaster={sessao!.papel === "admin_erp"}
        recursos={sessao!.recursos}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {indicadores.map(({ titulo, valor, icone: Icone }) => (
          <Card key={titulo}>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>{titulo}</CardTitle>
              <Icone className="size-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{valor}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Vendas nos últimos 7 dias</CardTitle>
            <p className="text-2xl font-semibold tracking-tight tabular-nums">
              {formatarMoeda(dias.reduce((t, d) => t + d.valor, 0))}
            </p>
          </CardHeader>
          <CardContent>
            <div className="mt-6 flex h-40 items-end gap-2">
              {dias.map(({ dia, valor }) => (
                <div key={dia.toISOString()} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                  <div
                    className="w-full max-w-10 rounded-t-md bg-primary/85 transition-all hover:bg-primary"
                    style={{ height: `${Math.max((valor / maiorDia) * 100, valor ? 4 : 1.5)}%` }}
                    title={`${dia.toLocaleDateString("pt-BR")}: ${formatarMoeda(valor)}`}
                  />
                  <span className="text-xs text-muted-foreground capitalize">
                    {dia.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Últimos pedidos</CardTitle>
            <Link href="/pedidos" className="flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              Ver todos <ArrowRight className="size-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {recentes.length === 0 ? (
              <div className="mt-4 flex flex-col items-center gap-2 py-8 text-center">
                <ShoppingCart className="size-6 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">Nenhum pedido registrado ainda.</p>
              </div>
            ) : (
              <ul className="mt-2 divide-y">
                {recentes.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{p.clientes?.nome_razao_social ?? "—"}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        #{p.numero_pedido} · {formatarData(p.data_criacao)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <PedidoStatusBadge status={p.status} />
                      <span className="w-24 text-right text-sm font-medium tabular-nums">{formatarMoeda(p.valor_final)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Link href="/produtos" className="group">
          <Card className="flex-row items-center gap-4 p-5 transition-colors group-hover:border-primary/40">
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Package className="size-5" />
            </span>
            <div className="flex-1">
              <p className="font-medium">Produtos ativos</p>
              <p className="text-sm text-muted-foreground">{produtosRes.count ?? 0} no catálogo</p>
            </div>
            <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
          </Card>
        </Link>
        <Link href="/clientes" className="group">
          <Card className="flex-row items-center gap-4 p-5 transition-colors group-hover:border-primary/40">
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Users className="size-5" />
            </span>
            <div className="flex-1">
              <p className="font-medium">Clientes</p>
              <p className="text-sm text-muted-foreground">{clientesRes.count ?? 0} ativos na base</p>
            </div>
            <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
          </Card>
        </Link>
      </div>
    </>
  );
}
