
/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable react-hooks/set-state-in-effect */
/* eslint-disable react-hooks/exhaustive-deps */
"use client";

import { useEffect, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const empresaId = "bed099fe-212d-4660-97ff-e40c2d5b9ff0";

function valorPedido(pedido: any, ...campos: string[]) {
  const campo = campos.find((nome) => pedido[nome] !== null && pedido[nome] !== undefined);
  return campo ? pedido[campo] : "-";
}

function formatarValor(valor: unknown) {
  const numero = Number(valor);
  return Number.isFinite(numero)
    ? numero.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
    : "-";
}

export default function Pedidos() {
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
  const [pedidos, setPedidos] = useState<any[]>([]);
  const [itensPedido, setItensPedido] = useState<any[]>([]);
  const [pedidoSelecionado, setPedidoSelecionado] = useState<any | null>(null);
  const [carregandoPedidos, setCarregandoPedidos] = useState(true);
  const [carregandoItens, setCarregandoItens] = useState(false);
  const [clientes, setClientes] = useState<any[]>([]);
  const [produtos, setProdutos] = useState<any[]>([]);
  const [clienteId, setClienteId] = useState("");
  const [buscaCliente, setBuscaCliente] = useState("");
  const [listaClientesAberta, setListaClientesAberta] = useState(false);
  const [status, setStatus] = useState("pendente");
  const [observacoes, setObservacoes] = useState("");
  const [produtoId, setProdutoId] = useState("");
  const [quantidade, setQuantidade] = useState("1");
  const [itensCadastro, setItensCadastro] = useState<any[]>([]);
  const [carregandoCadastro, setCarregandoCadastro] = useState(false);
  const [dialogAberto, setDialogAberto] = useState(false);

  const clientesFiltrados = clientes.filter((cliente) => {
    const busca = buscaCliente.toLowerCase();
    return String(valorPedido(cliente, "nome_razao_social", "nome", "razao_social"))
      .toLowerCase()
      .includes(busca);
  });

  const totalCadastro = itensCadastro.reduce(
    (total, item) => total + item.subtotal,
    0,
  );

  async function fetchPedidos() {
    setCarregandoPedidos(true);
    const { data, error } = await supabase
      .from("pedidos")
      .select("*")
      .eq("empresa_id", empresaId);

    if (error) {
      console.error("Erro ao buscar pedidos:", error);
      setPedidos([]);
    } else {
      setPedidos(data || []);
    }
    setCarregandoPedidos(false);
  }

  async function fetchItensPedido(pedido: any) {
    setPedidoSelecionado(pedido);
    setCarregandoItens(true);

    const { data, error } = await supabase
      .from("itens_pedido")
      .select("*")
      .eq("pedido_id", pedido.id);

    if (error) {
      console.error("Erro ao buscar itens do pedido:", error);
      setItensPedido([]);
    } else {
      setItensPedido(data || []);
    }
    setCarregandoItens(false);
  }

  async function fetchDadosCadastro() {
    const [{ data: clientesData, error: clientesError }, { data: produtosData, error: produtosError }] =
      await Promise.all([
        supabase.from("clientes").select("*").eq("empresa_id", empresaId),
        supabase.from("itens").select("*").eq("empresa_id", empresaId),
      ]);

    if (clientesError) {
      console.error("Erro ao buscar clientes:", clientesError);
    } else {
      setClientes(clientesData || []);
    }

    if (produtosError) {
      console.error("Erro ao buscar produtos:", produtosError);
    } else {
      setProdutos(produtosData || []);
    }
  }

  function adicionarItem() {
    const produto = produtos.find((item) => item.id === produtoId);
    const quantidadeNumerica = Number(quantidade.replace(",", "."));

    if (!produto || !Number.isFinite(quantidadeNumerica) || quantidadeNumerica <= 0) {
      alert("Selecione um produto e informe uma quantidade válida.");
      return;
    }

    const preco = Number(valorPedido(produto, "preco", "valor").toString().replace(",", "."));
    const itemExistente = itensCadastro.find((item) => item.produto_id === produto.id);

    if (itemExistente) {
      setItensCadastro((itens) => itens.map((item) => {
        if (item.produto_id !== produto.id) return item;
        const novaQuantidade = item.quantidade + quantidadeNumerica;
        return { ...item, quantidade: novaQuantidade, subtotal: novaQuantidade * item.preco_unitario };
      }));
    } else {
      setItensCadastro((itens) => [
        ...itens,
        {
          produto_id: produto.id,
          nome: valorPedido(produto, "nome", "descricao"),
          quantidade: quantidadeNumerica,
          preco_unitario: Number.isFinite(preco) ? preco : 0,
          subtotal: (Number.isFinite(preco) ? preco : 0) * quantidadeNumerica,
        },
      ]);
    }

    setProdutoId("");
    setQuantidade("1");
  }

  function removerItem(produtoSelecionadoId: string) {
    setItensCadastro((itens) => itens.filter((item) => item.produto_id !== produtoSelecionadoId));
  }

  async function handleCadastrarPedido(event: React.FormEvent) {
    event.preventDefault();

    if (!clienteId) {
      alert("Selecione um cliente.");
      return;
    }

    if (itensCadastro.length === 0) {
      alert("Adicione pelo menos um produto ao pedido.");
      return;
    }

    setCarregandoCadastro(true);

    const { data: pedido, error } = await supabase.from("pedidos").insert({
      empresa_id: empresaId,
      cliente_id: clienteId,
      status,
      observacoes: observacoes || null,
      valor_total: totalCadastro,
    }).select("id").single();

    if (error) {
      setCarregandoCadastro(false);
      alert("Erro ao cadastrar pedido: " + error.message);
      return;
    }

    const { error: itensError } = await supabase.from("itens_pedido").insert(
      itensCadastro.map((item) => ({
        pedido_id: pedido.id,
        produto_id: item.produto_id,
        quantidade: item.quantidade,
        preco_unitario: item.preco_unitario,
        subtotal: item.subtotal,
      })),
    );

    setCarregandoCadastro(false);

    if (itensError) {
      alert("Pedido criado, mas houve um erro ao cadastrar os produtos: " + itensError.message);
      return;
    }

    setClienteId("");
    setBuscaCliente("");
    setStatus("pendente");
    setObservacoes("");
    setItensCadastro([]);
    setDialogAberto(false);
    await fetchPedidos();
  }

  useEffect(() => {
    fetchPedidos();
    fetchDadosCadastro();
  }, []);

  return (
    <>
      <header className="bg-zinc-900 text-white shadow-md">
        <div className="flex items-center justify-between gap-4 p-4">
          <div>
            <h1 className="text-xl font-bold">Pedidos</h1>
            <p className="text-sm text-zinc-300">Selecione um pedido para visualizar seus produtos.</p>
          </div>
          <Dialog open={dialogAberto} onOpenChange={setDialogAberto}>
            <DialogTrigger render={<Button>Adicionar Pedido</Button>} />
            <DialogContent className="max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <FieldTitle>Adicionar Pedido</FieldTitle>
                <FieldDescription>Adicione um novo pedido ao sistema.</FieldDescription>
              </DialogHeader>
              <form onSubmit={handleCadastrarPedido}>
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="cliente_id" className="grid gap-2">
                      Cliente
                      <div className="relative">
                        <Input
                          id="cliente_id"
                          placeholder="Digite o nome do cliente"
                          value={buscaCliente}
                          onFocus={() => setListaClientesAberta(true)}
                          onChange={(event) => {
                            setBuscaCliente(event.target.value);
                            setClienteId("");
                            setListaClientesAberta(true);
                          }}
                          required
                        />
                        {listaClientesAberta && (
                          <div className="absolute z-10 mt-1 max-h-40 w-full overflow-y-auto rounded-md border bg-background p-1 text-foreground shadow-md">
                            {clientesFiltrados.length === 0 ? (
                              <p className="p-2 text-sm text-muted-foreground">Nenhum cliente encontrado.</p>
                            ) : (
                              clientesFiltrados.map((cliente) => (
                                <button
                                  key={cliente.id}
                                  type="button"
                                  className="block w-full rounded-sm p-2 text-left text-sm hover:bg-muted"
                                  onClick={() => {
                                    setClienteId(cliente.id);
                                    setBuscaCliente(valorPedido(cliente, "nome_razao_social", "nome", "razao_social"));
                                    setListaClientesAberta(false);
                                  }}
                                >
                                  {valorPedido(cliente, "nome_razao_social", "nome", "razao_social")}
                                </button>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    </FieldLabel>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="status" className="grid gap-2">
                      Status
                      <Select value={status} onValueChange={(value) => setStatus(value || "pendente")}>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Selecione o status" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="pendente">Pendente</SelectItem>
                            <SelectItem value="em_andamento">Em andamento</SelectItem>
                            <SelectItem value="concluido">Concluído</SelectItem>
                            <SelectItem value="cancelado">Cancelado</SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </FieldLabel>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="produto_id" className="grid gap-2">
                      Produto
                      <div className="flex gap-2">
                        <Select value={produtoId} onValueChange={(value) => setProdutoId(value || "")}>
                          <SelectTrigger id="produto_id" className="min-w-0 flex-1">
                            <SelectValue placeholder="Selecione um produto" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {produtos.map((produto) => (
                                <SelectItem key={produto.id} value={produto.id}>
                                  {valorPedido(produto, "nome", "descricao")} - {formatarValor(valorPedido(produto, "preco", "valor"))}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                        <Input
                          className="w-24"
                          type="number"
                          min="0.01"
                          step="0.01"
                          aria-label="Quantidade"
                          value={quantidade}
                          onChange={(event) => setQuantidade(event.target.value)}
                        />
                        <Button type="button" onClick={adicionarItem}>Adicionar</Button>
                      </div>
                    </FieldLabel>
                  </Field>
                  <Field>
                    <FieldTitle>Produtos selecionados</FieldTitle>
                    {itensCadastro.length === 0 ? (
                      <p className="text-sm text-muted-foreground">Nenhum produto adicionado.</p>
                    ) : (
                      <div className="space-y-2">
                        {itensCadastro.map((item) => (
                          <div key={item.produto_id} className="flex items-center justify-between gap-3 rounded-md border p-2 text-sm">
                            <span>{item.nome} x {item.quantidade}</span>
                            <span className="flex items-center gap-2">
                              {formatarValor(item.subtotal)}
                              <Button type="button" variant="outline" size="sm" onClick={() => removerItem(item.produto_id)}>
                                Remover
                              </Button>
                            </span>
                          </div>
                        ))}
                        <p className="text-right font-semibold">Total: {formatarValor(totalCadastro)}</p>
                      </div>
                    )}
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="observacoes" className="grid gap-2">
                      Observações
                      <Input
                        id="observacoes"
                        placeholder="Observações do pedido"
                        value={observacoes}
                        onChange={(event) => setObservacoes(event.target.value)}
                      />
                    </FieldLabel>
                  </Field>
                </FieldGroup>
                <DialogFooter className="mt-4">
                  <Button type="submit" disabled={carregandoCadastro}>
                    {carregandoCadastro ? "Finalizando..." : "Finalizar pedido"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </header>

      <main className="space-y-8 p-4">
        <section>
          <Table>
            <TableCaption>Lista de pedidos cadastrados.</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Número</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Data</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {carregandoPedidos ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center">Carregando pedidos...</TableCell>
                </TableRow>
              ) : pedidos.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center">Nenhum pedido cadastrado</TableCell>
                </TableRow>
              ) : (
                pedidos.map((pedido) => (
                  <TableRow
                    key={pedido.id}
                    data-state={pedidoSelecionado?.id === pedido.id ? "selected" : undefined}
                    className="cursor-pointer"
                    onClick={() => fetchItensPedido(pedido)}
                  >
                    <TableCell>{valorPedido(pedido, "numero", "numero_pedido", "id")}</TableCell>
                    <TableCell>{valorPedido(pedido, "cliente_nome", "nome_cliente", "cliente_id")}</TableCell>
                    <TableCell>{valorPedido(pedido, "data_pedido", "created_at")}</TableCell>
                    <TableCell>{valorPedido(pedido, "status", "situacao")}</TableCell>
                    <TableCell>{formatarValor(valorPedido(pedido, "valor_total", "total"))}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </section>

        <section>
          <h2 className="mb-3 text-lg font-semibold">
            {pedidoSelecionado
              ? `Produtos do pedido ${valorPedido(pedidoSelecionado, "numero", "numero_pedido", "id")}`
              : "Produtos do pedido selecionado"}
          </h2>
          <Table>
            <TableCaption>Itens vinculados ao pedido selecionado.</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Produto</TableHead>
                <TableHead>Quantidade</TableHead>
                <TableHead>Preço unitário</TableHead>
                <TableHead>Subtotal</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!pedidoSelecionado ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center">Selecione um pedido acima</TableCell>
                </TableRow>
              ) : carregandoItens ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center">Carregando produtos...</TableCell>
                </TableRow>
              ) : itensPedido.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center">Nenhum produto neste pedido</TableCell>
                </TableRow>
              ) : (
                itensPedido.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>{valorPedido(item, "produto_nome", "nome_produto", "produto_id", "item_id")}</TableCell>
                    <TableCell>{valorPedido(item, "quantidade", "qtd")}</TableCell>
                    <TableCell>{formatarValor(valorPedido(item, "preco_unitario", "preco"))}</TableCell>
                    <TableCell>{formatarValor(valorPedido(item, "subtotal", "valor_total", "total"))}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </section>
      </main>
    </>
  );
}
