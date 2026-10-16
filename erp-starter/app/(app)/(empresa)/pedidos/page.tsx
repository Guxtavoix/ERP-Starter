"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Ban, CheckCircle2, Eye, FileText, Loader2, Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { useEmpresaAtiva, useSessao } from "@/lib/empresa-context";
import { formatarData, formatarDataSimples, formatarMoeda, formatarNumero, hojeBrasil, parseDecimal } from "@/lib/format";
import { STATUS_ABERTOS, STATUS_PEDIDO, type Cliente, type ItemPedido, type Pedido, type Produto } from "@/lib/tipos";
import { PageHeader } from "@/components/page-header";
import { ListToolbar } from "@/components/list-toolbar";
import { PedidoStatusBadge } from "@/components/status-badge";
import { FaturarNfeDialog } from "@/components/faturar-nfe-dialog";
import { NotaAcoes, NotaEventos, NotaStatusBadge } from "@/components/nota-acoes";
import { EventoNfeDialog, type NotaParaEvento, type TipoEventoNfe } from "@/components/evento-nfe-dialog";
import { Badge } from "@/components/ui/badge";
import { RowActions } from "@/components/row-actions";
import { SimpleSelect } from "@/components/simple-select";
import { LinhaVazia, LinhasCarregando } from "@/components/table-states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Filtro = "todos" | (typeof STATUS_PEDIDO)[number];
type ItemCarrinho = { produto: Produto; quantidade: number };
type NotaResumo = {
  id: number;
  numero: number;
  serie: number;
  simulacao: boolean;
  status: string;
  valor_total: number;
  criado_em: string;
  nfe_eventos: { id: number; tipo: string; sequencia: number; status: string; simulacao: boolean }[];
};

const STATUS_OPCOES = Object.fromEntries(STATUS_PEDIDO.map((s) => [s, s]));
// Na criação, o pedido só pode nascer aberto
const STATUS_INICIAIS = Object.fromEntries(STATUS_ABERTOS.map((s) => [s, s]));

// ---------- Busca de cliente (combobox simples) ----------
function BuscaCliente({
  clientes,
  selecionado,
  onSelecionar,
}: {
  clientes: Cliente[];
  selecionado: Cliente | null;
  onSelecionar: (c: Cliente | null) => void;
}) {
  const [texto, setTexto] = useState("");
  const [aberto, setAberto] = useState(false);

  const opcoes = useMemo(() => {
    const termo = texto.trim().toLowerCase();
    return clientes
      .filter((c) => !termo || [c.nome_razao_social, c.nome_fantasia_apelido, c.documento].some((v) => v?.toLowerCase().includes(termo)))
      .slice(0, 8);
  }, [clientes, texto]);

  if (selecionado) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-2xl border bg-muted/40 px-3 py-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{selecionado.nome_razao_social}</p>
          <p className="truncate text-xs text-muted-foreground">
            {[selecionado.cidade, selecionado.estado].filter(Boolean).join("/") || selecionado.email || "—"}
          </p>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={() => onSelecionar(null)}>
          Trocar
        </Button>
      </div>
    );
  }

  return (
    <div className="relative">
      <Input
        id="cliente"
        placeholder="Digite o nome ou documento do cliente"
        value={texto}
        autoComplete="off"
        onFocus={() => setAberto(true)}
        onBlur={() => setTimeout(() => setAberto(false), 150)}
        onChange={(e) => {
          setTexto(e.target.value);
          setAberto(true);
        }}
      />
      {aberto && (
        <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-2xl border bg-popover p-1 shadow-lg">
          {opcoes.length === 0 ? (
            <p className="p-2 text-sm text-muted-foreground">Nenhum cliente encontrado.</p>
          ) : (
            opcoes.map((c) => (
              <button
                key={c.id}
                type="button"
                className="block w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-accent hover:text-accent-foreground"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onSelecionar(c);
                  setTexto("");
                  setAberto(false);
                }}
              >
                <span className="font-medium">{c.nome_razao_social}</span>
                {c.cidade && <span className="ml-2 text-xs text-muted-foreground">{c.cidade}/{c.estado}</span>}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

// ---------- Página ----------
export default function PedidosPage() {
  const { empresaId } = useEmpresaAtiva();
  // Usuário comum cria e finaliza pedidos; alterar status/cancelar fica com os admins.
  const ehAdmin = useSessao().papel !== "usuario_comum";
  const supabase = useMemo(() => createClient(), []);

  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("Emitido");

  // Detalhe
  const [detalhe, setDetalhe] = useState<Pedido | null>(null);
  const [itensDetalhe, setItensDetalhe] = useState<ItemPedido[]>([]);
  const [carregandoItens, setCarregandoItens] = useState(false);

  // Cadastro
  const [novoAberto, setNovoAberto] = useState(false);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [produtoId, setProdutoId] = useState("");
  const [quantidade, setQuantidade] = useState("1");
  const [carrinho, setCarrinho] = useState<ItemCarrinho[]>([]);
  const [desconto, setDesconto] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [status, setStatus] = useState<string>("Emitido");
  const [dataEntrega, setDataEntrega] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [finalizando, setFinalizando] = useState(false);
  const [notasDetalhe, setNotasDetalhe] = useState<NotaResumo[]>([]);
  const [faturando, setFaturando] = useState<Pedido | null>(null);
  const [evento, setEvento] = useState<{ nota: NotaParaEvento; tipo: TipoEventoNfe } | null>(null);

  const carregar = useCallback(async () => {
    const { data, error } = await supabase
      .from("pedidos")
      .select("*, clientes(nome_razao_social)")
      .eq("empresa_id", empresaId)
      .order("data_criacao", { ascending: false });

    if (error) toast.error("Não foi possível carregar os pedidos.", { description: error.message });
    else setPedidos((data as Pedido[]) ?? []);
    setCarregando(false);
  }, [supabase, empresaId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- busca inicial
    carregar();
  }, [carregar]);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return pedidos.filter((p) => {
      if (filtro !== "todos" && p.status !== filtro) return false;
      if (!termo) return true;
      return String(p.numero_pedido).includes(termo) || p.clientes?.nome_razao_social?.toLowerCase().includes(termo);
    });
  }, [pedidos, busca, filtro]);

  // ----- Detalhe -----
  async function abrirDetalhe(pedido: Pedido) {
    setDetalhe(pedido);
    setItensDetalhe([]);
    setCarregandoItens(true);
    const { data, error } = await supabase
      .from("itens_pedido")
      .select("*, itens(nome, unidade)")
      .eq("pedido_id", pedido.id);
    if (error) toast.error("Não foi possível carregar os itens.", { description: error.message });
    else setItensDetalhe((data as ItemPedido[]) ?? []);
    setCarregandoItens(false);
    const { data: notas } = await supabase
      .from("notas_fiscais")
      .select("id, numero, serie, simulacao, status, valor_total, criado_em, nfe_eventos(id, tipo, sequencia, status, simulacao)")
      .eq("pedido_id", pedido.id)
      .order("criado_em", { ascending: false });
    setNotasDetalhe((notas as NotaResumo[]) ?? []);
  }

  async function alterarStatus(pedido: Pedido, novoStatus: string) {
    const { error } = await supabase.from("pedidos").update({ status: novoStatus }).eq("id", pedido.id);
    if (error) {
      toast.error("Não foi possível alterar o status.", { description: error.message });
      return;
    }
    toast.success(`Pedido nº ${pedido.numero_pedido}: ${novoStatus}.`);
    if (detalhe?.id === pedido.id) setDetalhe({ ...pedido, status: novoStatus });
    carregar();
  }

  async function finalizarPedido(pedido: Pedido) {
    setFinalizando(true);
    const { error } = await supabase.rpc("finalizar_pedido", { p_pedido_id: pedido.id });
    setFinalizando(false);
    if (error) {
      toast.error("Não foi possível finalizar o pedido.", { description: error.message });
      return;
    }
    toast.success(`Pedido nº ${pedido.numero_pedido} finalizado.`);
    if (detalhe?.id === pedido.id) setDetalhe({ ...pedido, status: "Finalizado" });
    carregar();
  }

  // ----- Cadastro -----
  async function abrirNovo() {
    setCliente(null);
    setCarrinho([]);
    setProdutoId("");
    setQuantidade("1");
    setDesconto("");
    setObservacoes("");
    setStatus("Emitido");
    setDataEntrega(hojeBrasil());
    setNovoAberto(true);

    const [c, p] = await Promise.all([
      supabase.from("clientes").select("*").eq("empresa_id", empresaId).neq("ativo", false).order("nome_razao_social"),
      supabase.from("itens").select("*").eq("empresa_id", empresaId).neq("ativo", false).order("nome"),
    ]);
    if (c.error || p.error) toast.error("Não foi possível carregar clientes e produtos.");
    setClientes(c.data ?? []);
    setProdutos(p.data ?? []);
  }

  function adicionarProduto() {
    const produto = produtos.find((p) => String(p.id) === produtoId);
    const qtd = parseDecimal(quantidade);
    if (!produto || !Number.isFinite(qtd) || qtd <= 0) {
      toast.error("Selecione um produto e informe uma quantidade válida.");
      return;
    }
    setCarrinho((itens) => {
      const existente = itens.find((i) => i.produto.id === produto.id);
      if (existente) return itens.map((i) => (i === existente ? { ...i, quantidade: i.quantidade + qtd } : i));
      return [...itens, { produto, quantidade: qtd }];
    });
    setProdutoId("");
    setQuantidade("1");
  }

  function mudarQuantidade(id: number, delta: number) {
    setCarrinho((itens) =>
      itens.map((i) => (i.produto.id === id ? { ...i, quantidade: Math.max(1, i.quantidade + delta) } : i))
    );
  }

  const subtotal = carrinho.reduce((t, i) => t + (i.produto.preco ?? 0) * i.quantidade, 0);
  const valorDesconto = Math.min(Math.max(parseDecimal(desconto) || 0, 0), subtotal);
  const total = subtotal - valorDesconto;

  async function criarPedido(e: React.FormEvent) {
    e.preventDefault();
    if (!cliente) {
      toast.error("Selecione um cliente.");
      return;
    }
    if (carrinho.length === 0) {
      toast.error("Adicione pelo menos um produto.");
      return;
    }
    if (!dataEntrega) {
      toast.error("Informe a data de entrega.");
      return;
    }

    setSalvando(true);
    const { error } = await supabase.rpc("criar_pedido", {
      p_cliente_id: cliente.id,
      p_itens: carrinho.map((i) => ({ item_id: i.produto.id, quantidade: i.quantidade })),
      p_status: status,
      p_desconto: valorDesconto,
      p_observacoes: observacoes.trim() || null,
      p_empresa_id: empresaId,
      p_data_entrega: dataEntrega,
    });
    setSalvando(false);

    if (error) {
      toast.error("Erro ao criar o pedido.", { description: error.message });
      return;
    }

    toast.success("Pedido criado com sucesso.");
    setNovoAberto(false);
    carregar();
  }

  const opcoesProdutos = Object.fromEntries(
    produtos.map((p) => [String(p.id), `${p.nome} — ${formatarMoeda(p.preco)}`])
  );

  return (
    <>
      <PageHeader titulo="Pedidos" descricao="Acompanhe as vendas e o andamento de cada pedido.">
        <Button onClick={abrirNovo}>
          <Plus />
          Novo pedido
        </Button>
      </PageHeader>

      <Card className="overflow-hidden">
        <ListToolbar
          busca={busca}
          onBusca={setBusca}
          placeholder="Buscar por nº do pedido ou cliente"
          filtro={filtro}
          onFiltro={setFiltro}
          filtros={[
            { valor: "todos", label: `Todos (${pedidos.length})` },
            ...STATUS_PEDIDO.map((s) => ({ valor: s, label: s })),
          ]}
        />
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">Nº</TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead>Entrega</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {carregando ? (
              <LinhasCarregando colunas={6} />
            ) : filtrados.length === 0 ? (
              <LinhaVazia
                colunas={6}
                icone={<ShoppingCart />}
                titulo={pedidos.length ? "Nenhum pedido encontrado" : "Nenhum pedido ainda"}
                descricao={pedidos.length ? "Tente outra busca ou filtro." : "Clique em “Novo pedido” para registrar a primeira venda."}
              />
            ) : (
              filtrados.map((p) => (
                <TableRow key={p.id} className="cursor-pointer" onClick={() => abrirDetalhe(p)}>
                  <TableCell className="pl-4 font-medium tabular-nums">#{p.numero_pedido}</TableCell>
                  <TableCell>{p.clientes?.nome_razao_social ?? "—"}</TableCell>
                  <TableCell className="tabular-nums">{formatarDataSimples(p.data_entrega)}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <PedidoStatusBadge status={p.status} />
                      {p.status_nfe && p.status_nfe !== "Não Emitida" && (
                        <Badge variant="neutral" title="Nota fiscal">
                          <FileText /> NF-e {p.status_nfe.toLowerCase()}
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{formatarMoeda(p.valor_final)}</TableCell>
                  <TableCell className="pr-3">
                    <RowActions
                      acoes={[
                        { label: "Ver detalhes", icone: <Eye />, onClick: () => abrirDetalhe(p) },
                        ...(STATUS_ABERTOS.includes(p.status)
                          ? [{ label: "Finalizar pedido", icone: <CheckCircle2 />, onClick: () => finalizarPedido(p) }]
                          : []),
                        ...(ehAdmin && p.status !== "Cancelado"
                          ? [{ label: "Cancelar pedido", icone: <Ban />, onClick: () => alterarStatus(p, "Cancelado"), destrutiva: true }]
                          : []),
                      ]}
                    />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {/* ----- Detalhe do pedido ----- */}
      <Dialog open={!!detalhe} onOpenChange={(aberto) => !aberto && setDetalhe(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          {detalhe && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  Pedido #{detalhe.numero_pedido}
                  <PedidoStatusBadge status={detalhe.status} />
                </DialogTitle>
                <DialogDescription>
                  {detalhe.clientes?.nome_razao_social ?? "—"} · Criado em {formatarData(detalhe.data_criacao)} · Entrega{" "}
                  {formatarDataSimples(detalhe.data_entrega)}
                </DialogDescription>
              </DialogHeader>

              <div className="overflow-hidden rounded-2xl border">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="pl-4">Produto</TableHead>
                      <TableHead className="text-right">Qtd.</TableHead>
                      <TableHead className="text-right">Unitário</TableHead>
                      <TableHead className="pr-4 text-right">Subtotal</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {carregandoItens ? (
                      <LinhasCarregando colunas={4} linhas={2} />
                    ) : (
                      itensDetalhe.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell className="pl-4">{item.itens?.nome ?? `Produto ${item.item_id}`}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatarNumero(item.quantidade)} {item.itens?.unidade}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{formatarMoeda(item.preco_unitario)}</TableCell>
                          <TableCell className="pr-4 text-right tabular-nums">{formatarMoeda(item.preco_total)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              <dl className="ml-auto w-full max-w-60 space-y-1 text-sm">
                <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd className="tabular-nums">{formatarMoeda(detalhe.valor_total)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Desconto</dt><dd className="tabular-nums">− {formatarMoeda(detalhe.valor_desconto)}</dd></div>
                <div className="flex justify-between border-t pt-1 text-base font-semibold"><dt>Total</dt><dd className="tabular-nums">{formatarMoeda(detalhe.valor_final)}</dd></div>
              </dl>

              {detalhe.observacoes && (
                <div className="rounded-2xl bg-muted/50 p-3 text-sm">
                  <p className="mb-1 text-xs font-medium text-muted-foreground">Observações</p>
                  {detalhe.observacoes}
                </div>
              )}

              {notasDetalhe.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">Notas fiscais</p>
                  <ul className="divide-y rounded-2xl border text-sm">
                    {notasDetalhe.map((n) => (
                      <li key={n.id} className="flex items-start gap-3 px-3 py-2">
                        <FileText className="mt-1 size-4 shrink-0 text-muted-foreground" />
                        <div className="min-w-0 flex-1">
                          <p>
                            NF-e nº {n.numero} · série {n.serie}
                            <span className="ml-2 inline-flex"><NotaStatusBadge status={n.status} simulacao={n.simulacao} /></span>
                          </p>
                          <NotaEventos eventos={n.nfe_eventos ?? []} />
                        </div>
                        <span className="mt-0.5 tabular-nums">{formatarMoeda(n.valor_total)}</span>
                        <NotaAcoes
                          id={n.id}
                          status={n.status}
                          onEvento={ehAdmin ? (tipo) => setEvento({ nota: n, tipo }) : undefined}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
                {ehAdmin ? (
                  <div className="flex items-center gap-2">
                    <Label htmlFor="status_detalhe" className="shrink-0">Status</Label>
                    <div className="w-44">
                      <SimpleSelect
                        id="status_detalhe"
                        value={detalhe.status}
                        onChange={(v) => v && v !== detalhe.status && alterarStatus(detalhe, v)}
                        opcoes={STATUS_OPCOES}
                      />
                    </div>
                  </div>
                ) : (
                  <span />
                )}
                <div className="flex flex-col gap-2 sm:flex-row">
                {ehAdmin && detalhe.status === "Finalizado" && (
                  <Button variant="outline" onClick={() => setFaturando(detalhe)}>
                    <FileText />
                    Faturar NF-e
                  </Button>
                )}
                {STATUS_ABERTOS.includes(detalhe.status) && (
                  <Button onClick={() => finalizarPedido(detalhe)} disabled={finalizando}>
                    {finalizando ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
                    Finalizar pedido
                  </Button>
                )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <EventoNfeDialog
        nota={evento?.nota ?? null}
        tipo={evento?.tipo ?? "cce"}
        onFechar={() => setEvento(null)}
        onRegistrado={() => {
          carregar();
          if (detalhe) abrirDetalhe(detalhe);
        }}
      />

      <FaturarNfeDialog
        pedido={faturando}
        onFechar={() => setFaturando(null)}
        onEmitida={() => {
          carregar();
          if (detalhe) abrirDetalhe(detalhe);
        }}
      />

      {/* ----- Novo pedido ----- */}
      <Dialog open={novoAberto} onOpenChange={setNovoAberto}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Novo pedido</DialogTitle>
            <DialogDescription>Escolha o cliente, adicione os produtos e defina a data de entrega.</DialogDescription>
          </DialogHeader>

          <form onSubmit={criarPedido} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="cliente">Cliente *</Label>
              <BuscaCliente clientes={clientes} selecionado={cliente} onSelecionar={setCliente} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="produto">Produtos *</Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="min-w-0 flex-1">
                  <SimpleSelect id="produto" value={produtoId} onChange={setProdutoId} opcoes={opcoesProdutos} placeholder="Selecione um produto" />
                </div>
                <div className="flex gap-2">
                  <Input
                    className="w-24"
                    inputMode="decimal"
                    aria-label="Quantidade"
                    value={quantidade}
                    onChange={(e) => setQuantidade(e.target.value)}
                  />
                  <Button type="button" variant="secondary" onClick={adicionarProduto}>
                    <Plus />
                    Adicionar
                  </Button>
                </div>
              </div>

              {carrinho.length === 0 ? (
                <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                  Nenhum produto adicionado.
                </p>
              ) : (
                <ul className="divide-y rounded-2xl border">
                  {carrinho.map((i) => (
                    <li key={i.produto.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{i.produto.nome}</p>
                        <p className="text-xs text-muted-foreground">{formatarMoeda(i.produto.preco)} / {i.produto.unidade}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button type="button" variant="ghost" size="icon-xs" aria-label="Diminuir" onClick={() => mudarQuantidade(i.produto.id, -1)}>
                          <Minus />
                        </Button>
                        <span className="w-10 text-center tabular-nums">{formatarNumero(i.quantidade)}</span>
                        <Button type="button" variant="ghost" size="icon-xs" aria-label="Aumentar" onClick={() => mudarQuantidade(i.produto.id, 1)}>
                          <Plus />
                        </Button>
                      </div>
                      <span className="w-24 text-right font-medium tabular-nums">
                        {formatarMoeda((i.produto.preco ?? 0) * i.quantidade)}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Remover"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => setCarrinho((itens) => itens.filter((x) => x !== i))}
                      >
                        <Trash2 />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="data_entrega">Data de entrega *</Label>
                <Input
                  id="data_entrega"
                  type="date"
                  value={dataEntrega}
                  min={hojeBrasil()}
                  onChange={(e) => setDataEntrega(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="status">Status</Label>
                <SimpleSelect id="status" value={status} onChange={setStatus} opcoes={STATUS_INICIAIS} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="desconto">Desconto (R$)</Label>
                <Input id="desconto" inputMode="decimal" placeholder="0,00" value={desconto} onChange={(e) => setDesconto(e.target.value)} />
              </div>
              <div className="space-y-2 sm:col-span-3">
                <Label htmlFor="observacoes">Observações</Label>
                <Textarea id="observacoes" rows={2} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} placeholder="Prazo de entrega, forma de pagamento..." />
              </div>
            </div>

            <dl className="space-y-1 rounded-2xl bg-muted/50 p-4 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd className="tabular-nums">{formatarMoeda(subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Desconto</dt><dd className="tabular-nums">− {formatarMoeda(valorDesconto)}</dd></div>
              <div className="flex justify-between pt-1 text-base font-semibold"><dt>Total</dt><dd className="tabular-nums">{formatarMoeda(total)}</dd></div>
            </dl>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNovoAberto(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={salvando}>
                {salvando && <Loader2 className="animate-spin" />}
                Criar pedido
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
