"use client";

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
import { useState } from "react";
import { createBrowserClient } from "@supabase/ssr";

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
      setOpen(false);
    }
  }

  return (
    <>
      {/*Header secundário da página com botões referentes à página*/}
      <header className="bg-zinc-900 text-white shadow-md">
        <div className="flex justify-between p-4 items-center">
          <div>
            {/* Controlamos a abertura do Dialog pelo estado 'open' */}
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger
                render={
                  <Button variant="outline" className="w-full">
                    Adicionar Produto
                  </Button>
                }
              ></DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <FieldTitle>Adicionar Produto</FieldTitle>
                  <FieldDescription>
                    Adicione um novo produto ao seu catálogo.
                  </FieldDescription>
                </DialogHeader>

                {/* Envolvemos os campos em um formulário HTML padrão */}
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
                          type="text" // Alterado para text para aceitar a vírgula do replace do brasileiro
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
        </div>
      </header>

      {/*Lista de produtos cadastrados no sistema*/}
      <div className="p-4">
        <h1 className="text-xl font-bold">Produtos</h1>
      </div>
    </>
  );
}
