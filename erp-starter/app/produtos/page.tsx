/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable react-hooks/set-state-in-effect */
/* eslint-disable react-hooks/exhaustive-deps */
"use client";

import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import {
  Select,
  SelectItem,
  SelectGroup,
  SelectTrigger,
  SelectValue,
  SelectContent,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { useEffect, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { Filter } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

export default function Home() {
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [preco, setPreco] = useState("");
  const [unidade, setUnidade] = useState("");
  const [empresa_id] = useState("bed099fe-212d-4660-97ff-e40c2d5b9ff0");
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [ativo, setAtivo] = useState("TRUE");
  const [produtos, setProdutos] = useState<any[]>([]);
  const [carregandoProdutos, setCarregandoProdutos] = useState(true);
  const [filtroAtivo, setFiltroAtivo] = useState("todos");

  // Função para buscar produtos do Supabase
  async function fetchProdutos() {
    setCarregandoProdutos(true);
    const { data, error } = await supabase
      .from("itens")
      .select("*")
      .eq("empresa_id", empresa_id);

    if (error) {
      console.error("Erro ao buscar produtos:", error);
    } else {
      setProdutos(data || []);
    }
    setCarregandoProdutos(false);
  }

  // Função para filtrar produtos baseado no status ativo
  function getProdutosFiltrados() {
    if (filtroAtivo === "todos") {
      return produtos;
    }
    const apenasAtivos = filtroAtivo === "sim";
    return produtos.filter((produto) => produto.ativo === apenasAtivos);
  }

  // useEffect executa quando o componente monta
  useEffect(() => {
    fetchProdutos();
  }, []);

  async function handleCadastrarProduto(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    const precoFormatado = parseFloat(preco.replace(",", "."));

    if (isNaN(precoFormatado)) {
      alert("Por favor, insira um preço válido.");
      setLoading(false);
      return;
    }

    const { error } = await supabase.from("itens").insert([
      {
        nome: nome,
        descricao: descricao,
        preco: precoFormatado,
        unidade: unidade,
        empresa_id: empresa_id,
        ativo: ativo,
      },
    ]);

    setLoading(false);

    if (error) {
      alert("Erro ao cadastrar produto: " + error.message);
    } else {
      alert("Produto cadastrado com sucesso!");

      setNome("");
      setDescricao("");
      setPreco("");
      setUnidade("");
      setAtivo("");
      setOpen(false);

      // Busca novamente a lista de produtos após cadastrar
      await fetchProdutos();
    }
  }

  return (
    <>
      {/*Header secundário da página com botões referentes à página*/}
      <header className="text-white">
        <div className="flex justify-between p-4 items-center">
          {/*Botão de Cadastrar Produto*/}

          <div>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger
                render={<Button className="w-full bg-black">Adicionar Produto</Button>}
              ></DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <FieldTitle>Adicionar Produto</FieldTitle>
                  <FieldDescription>
                    Adicione um novo produto ao seu catálogo.
                  </FieldDescription>
                </DialogHeader>
                <form onSubmit={handleCadastrarProduto}>
                  <FieldGroup>
                    <Field className="grid gap-2">
                      <FieldLabel htmlFor="nome" className="grid gap-2">
                        Nome
                        <Input
                          id="nome"
                          type="text"
                          className="col-span-3"
                          placeholder="Coxinha"
                          value={nome}
                          onChange={(e) => setNome(e.target.value)}
                          required
                        />
                      </FieldLabel>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="descricao" className="grid gap-2">
                        Descrição
                        <Input
                          id="descricao"
                          type="text"
                          className="col-span-3"
                          placeholder="Deliciosa coxinha de frango"
                          value={descricao}
                          onChange={(e) => setDescricao(e.target.value)}
                        />
                      </FieldLabel>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="preco" className="grid gap-2">
                        Preço
                        <Input
                          id="preco"
                          type="text"
                          className="col-span-3"
                          placeholder="0,00"
                          value={preco}
                          onChange={(e) => setPreco(e.target.value)}
                          required
                        />
                      </FieldLabel>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="unidade" className="grid gap-2">
                        Unidade de Medida
                        <Select
                          value={unidade}
                          onValueChange={(value) => setUnidade(value || "")}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Selecione a unidade de medida" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="UN">Unidade</SelectItem>
                              <SelectItem value="KG">Quilo</SelectItem>
                              <SelectItem value="LT">Litro</SelectItem>
                              <SelectItem value="CX">Caixa</SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </FieldLabel>
                    </Field>
                  </FieldGroup>

                  <DialogFooter className="mt-4">
                    {/* Botão de submit dentro do formulário dispara o handleCadastrarProduto */}
                    <Button type="submit" disabled={loading}>
                      {loading ? "Adicionando..." : "Adicionar"}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
          {/*Botão de filtro*/}
          <div>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button className="w-full bg-black">
                    <Filter className="h-4 w-4" />
                  </Button>
                }
              />
              <DropdownMenuContent>
                <DropdownMenuRadioGroup
                  value={filtroAtivo}
                  onValueChange={setFiltroAtivo}
                >
                  <DropdownMenuLabel>Filtrar por Status</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuRadioItem value="todos">
                    Todos
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="sim">
                    Ativos
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="nao">
                    Inativos
                  </DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      {/*Lista de produtos cadastrados no sistema*/}
      <div>
        <div className="p-4">
          <h1 className="text-xl font-bold justify-center flex">Produtos</h1>
        </div>
        <div>
          <Table>
            <TableCaption>Lista de Produtos cadastrados.</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead>Preço</TableHead>
                <TableHead>Unidade</TableHead>
                <TableHead>Ativo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {carregandoProdutos ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center">
                    Carregando produtos...
                  </TableCell>
                </TableRow>
              ) : produtos.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center">
                    Nenhum produto cadastrado
                  </TableCell>
                </TableRow>
              ) : (
                getProdutosFiltrados().map((produto) => (
                  <TableRow key={produto.id}>
                    <TableCell>{produto.nome}</TableCell>
                    <TableCell>{produto.descricao}</TableCell>
                    <TableCell>{produto.preco}</TableCell>
                    <TableCell>{produto.unidade}</TableCell>
                    <TableCell>{produto.ativo ? "Sim" : "Não"}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </>
  );
}
