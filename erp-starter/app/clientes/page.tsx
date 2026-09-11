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

export default function Clientes() {
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );

  // Estados para formulário de cadastro
  const [nome_razao_social, setNome_razao_social] = useState("");
  const [nome_fantasia_apelido, setNome_fantasia_apelido] = useState("");
  const [tipo_pessoa, setTipo_pessoa] = useState("");
  const [documento, setDocumento] = useState("");
  const [email, setEmail] = useState("");
  const [telefone, setTelefone] = useState("");
  const [cep, setCep] = useState("");
  const [logradouro, setLogradouro] = useState("");
  const [numero, setNumero] = useState("");
  const [complemento, setComplemento] = useState("");
  const [bairro, setBairro] = useState("");
  const [cidade, setCidade] = useState("");
  const [estado, setEstado] = useState("");
  const [ativo, setAtivo] = useState("true");
  const [inscricao_estadual, setInscricao_estadual] = useState("");
  const [empresa_id] = useState("bed099fe-212d-4660-97ff-e40c2d5b9ff0");
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [clientes, setClientes] = useState<any[]>([]);
  const [carregandoClientes, setCarregandoClientes] = useState(true);
  const [filtroAtivo, setFiltroAtivo] = useState("todos");

  // Função para buscar clientes do Supabase
  async function fetchClientes() {
    setCarregandoClientes(true);

    const { data, error } = await supabase
      .from("clientes")
      .select("*")
      .eq("empresa_id", empresa_id);

    if (error) {
      console.error("Erro ao buscar clientes:", error);

      const { data: allData, error: allError } = await supabase
        .from("clientes")
        .select("*");

      if (allData) {
      }
    } else {
      setClientes(data || []);
    }
    setCarregandoClientes(false);
  }

  // Função para filtrar clientes baseado no status ativo
  function getClientesFiltrados() {
    if (filtroAtivo === "todos") {
      return clientes;
    }
    const apenasAtivos = filtroAtivo === "sim";
    return clientes.filter((cliente) => cliente.ativo === apenasAtivos);
  }

  // useEffect executa quando o componente monta
  useEffect(() => {
    fetchClientes();
  }, []);

  async function handleCadastrarCliente(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    const { error } = await supabase.from("clientes").insert([
      {
        nome_razao_social: nome_razao_social,
        nome_fantasia_apelido: nome_fantasia_apelido,
        tipo_pessoa: tipo_pessoa,
        documento: documento,
        email: email,
        telefone: telefone,
        cep: cep,
        logradouro: logradouro,
        numero: numero,
        complemento: complemento,
        bairro: bairro,
        cidade: cidade,
        estado: estado,
        ativo: ativo === "true",
        inscricao_estadual: inscricao_estadual,
        empresa_id: empresa_id,
      },
    ]);

    setLoading(false);

    if (error) {
      alert("Erro ao cadastrar cliente: " + error.message);
    } else {
      alert("Cliente cadastrado com sucesso!");

      // Limpar formulário
      setNome_razao_social("");
      setNome_fantasia_apelido("");
      setTipo_pessoa("");
      setDocumento("");
      setEmail("");
      setTelefone("");
      setCep("");
      setLogradouro("");
      setNumero("");
      setComplemento("");
      setBairro("");
      setCidade("");
      setEstado("");
      setAtivo("true");
      setInscricao_estadual("");
      setOpen(false);

      // Busca novamente a lista de clientes após cadastrar
      await fetchClientes();
    }
  }

  return (
    <>
      {/*Header secundário da página com botões referentes à página*/}
      <header className="bg-zinc-900 text-white shadow-md">
        <div className="flex justify-between p-4 items-center">
          {/*Header secundário da página com botões referentes à página*/}

          {/*Botão de Cadastrar Cliente*/}
          <div>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger
                render={<Button className="w-full">Adicionar Cliente</Button>}
              ></DialogTrigger>
              <DialogContent className="max-h-96 overflow-y-auto">
                <DialogHeader>
                  <FieldTitle>Adicionar Cliente</FieldTitle>
                  <FieldDescription>
                    Adicione um novo cliente ao seu sistema.
                  </FieldDescription>
                </DialogHeader>
                <form onSubmit={handleCadastrarCliente}>
                  <FieldGroup>
                    <Field className="grid gap-2">
                      <FieldLabel
                        htmlFor="nome_razao_social"
                        className="grid gap-2"
                      >
                        Nome/Razão Social
                        <Input
                          id="nome_razao_social"
                          type="text"
                          className="col-span-3"
                          placeholder="João Silva"
                          value={nome_razao_social}
                          onChange={(e) => setNome_razao_social(e.target.value)}
                          required
                        />
                      </FieldLabel>
                    </Field>

                    <Field>
                      <FieldLabel
                        htmlFor="nome_fantasia_apelido"
                        className="grid gap-2"
                      >
                        Nome Fantasia/Apelido
                        <Input
                          id="nome_fantasia_apelido"
                          type="text"
                          className="col-span-3"
                          placeholder="João"
                          value={nome_fantasia_apelido}
                          onChange={(e) =>
                            setNome_fantasia_apelido(e.target.value)
                          }
                        />
                      </FieldLabel>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="tipo_pessoa" className="grid gap-2">
                        Tipo de Pessoa
                        <Select
                          value={tipo_pessoa}
                          onValueChange={(value) => setTipo_pessoa(value || "")}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Selecione o tipo de pessoa" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="PF">Pessoa Física</SelectItem>
                              <SelectItem value="PJ">
                                Pessoa Jurídica
                              </SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </FieldLabel>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="documento" className="grid gap-2">
                        Documento (CPF/CNPJ)
                        <Input
                          id="documento"
                          type="text"
                          className="col-span-3"
                          placeholder="000.000.000-00"
                          value={documento}
                          onChange={(e) => setDocumento(e.target.value)}
                          required
                        />
                      </FieldLabel>
                    </Field>

                    <Field>
                      <FieldLabel
                        htmlFor="inscricao_estadual"
                        className="grid gap-2"
                      >
                        Inscrição Estadual
                        <Input
                          id="inscricao_estadual"
                          type="text"
                          className="col-span-3"
                          placeholder="123.456.789.012"
                          value={inscricao_estadual}
                          onChange={(e) =>
                            setInscricao_estadual(e.target.value)
                          }
                        />
                      </FieldLabel>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="email" className="grid gap-2">
                        Email
                        <Input
                          id="email"
                          type="email"
                          className="col-span-3"
                          placeholder="cliente@email.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          required
                        />
                      </FieldLabel>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="telefone" className="grid gap-2">
                        Telefone
                        <Input
                          id="telefone"
                          type="tel"
                          className="col-span-3"
                          placeholder="(11) 99999-9999"
                          value={telefone}
                          onChange={(e) => setTelefone(e.target.value)}
                        />
                      </FieldLabel>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="cep" className="grid gap-2">
                        CEP
                        <Input
                          id="cep"
                          type="text"
                          className="col-span-3"
                          placeholder="01310-100"
                          value={cep}
                          onChange={(e) => setCep(e.target.value)}
                        />
                      </FieldLabel>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="logradouro" className="grid gap-2">
                        Logradouro
                        <Input
                          id="logradouro"
                          type="text"
                          className="col-span-3"
                          placeholder="Rua Exemplo"
                          value={logradouro}
                          onChange={(e) => setLogradouro(e.target.value)}
                        />
                      </FieldLabel>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="numero" className="grid gap-2">
                        Número
                        <Input
                          id="numero"
                          type="text"
                          className="col-span-3"
                          placeholder="123"
                          value={numero}
                          onChange={(e) => setNumero(e.target.value)}
                        />
                      </FieldLabel>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="complemento" className="grid gap-2">
                        Complemento
                        <Input
                          id="complemento"
                          type="text"
                          className="col-span-3"
                          placeholder="Apto 45"
                          value={complemento}
                          onChange={(e) => setComplemento(e.target.value)}
                        />
                      </FieldLabel>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="bairro" className="grid gap-2">
                        Bairro
                        <Input
                          id="bairro"
                          type="text"
                          className="col-span-3"
                          placeholder="Centro"
                          value={bairro}
                          onChange={(e) => setBairro(e.target.value)}
                        />
                      </FieldLabel>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="cidade" className="grid gap-2">
                        Cidade
                        <Input
                          id="cidade"
                          type="text"
                          className="col-span-3"
                          placeholder="São Paulo"
                          value={cidade}
                          onChange={(e) => setCidade(e.target.value)}
                        />
                      </FieldLabel>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="estado" className="grid gap-2">
                        Estado
                        <Select
                          value={estado}
                          onValueChange={(value) => setEstado(value || "")}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Selecione o estado" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="AC">Acre</SelectItem>
                              <SelectItem value="AL">Alagoas</SelectItem>
                              <SelectItem value="AP">Amapá</SelectItem>
                              <SelectItem value="AM">Amazonas</SelectItem>
                              <SelectItem value="BA">Bahia</SelectItem>
                              <SelectItem value="CE">Ceará</SelectItem>
                              <SelectItem value="DF">
                                Distrito Federal
                              </SelectItem>
                              <SelectItem value="ES">Espírito Santo</SelectItem>
                              <SelectItem value="GO">Goiás</SelectItem>
                              <SelectItem value="MA">Maranhão</SelectItem>
                              <SelectItem value="MT">Mato Grosso</SelectItem>
                              <SelectItem value="MS">
                                Mato Grosso do Sul
                              </SelectItem>
                              <SelectItem value="MG">Minas Gerais</SelectItem>
                              <SelectItem value="PA">Pará</SelectItem>
                              <SelectItem value="PB">Paraíba</SelectItem>
                              <SelectItem value="PR">Paraná</SelectItem>
                              <SelectItem value="PE">Pernambuco</SelectItem>
                              <SelectItem value="PI">Piauí</SelectItem>
                              <SelectItem value="RJ">Rio de Janeiro</SelectItem>
                              <SelectItem value="RN">
                                Rio Grande do Norte
                              </SelectItem>
                              <SelectItem value="RS">
                                Rio Grande do Sul
                              </SelectItem>
                              <SelectItem value="RO">Rondônia</SelectItem>
                              <SelectItem value="RR">Roraima</SelectItem>
                              <SelectItem value="SC">Santa Catarina</SelectItem>
                              <SelectItem value="SP">São Paulo</SelectItem>
                              <SelectItem value="SE">Sergipe</SelectItem>
                              <SelectItem value="TO">Tocantins</SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </FieldLabel>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="ativo" className="grid gap-2">
                        Ativo
                        <Select
                          value={ativo}
                          onValueChange={(value) => setAtivo(value || "true")}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Selecione o status" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="true">Ativo</SelectItem>
                              <SelectItem value="false">Inativo</SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </FieldLabel>
                    </Field>
                  </FieldGroup>

                  <DialogFooter className="mt-4">
                    <Button type="submit" disabled={loading}>
                      {loading ? "Adicionando..." : "Adicionar"}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
          {/*Botão de Cadastrar Cliente*/}

          {/*Botão de filtro*/}
          <div>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button>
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
        {/*Botão de filtro*/}
      </header>

      {/*Lista de clientes cadastrados no sistema*/}
      <div>
        <div className="p-4">
          <h1 className="text-xl font-bold justify-center flex">Clientes</h1>
        </div>
        <div>
          <Table>
            <TableCaption>Lista de Clientes cadastrados.</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Nome/Razão Social</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Telefone</TableHead>
                <TableHead>Documento</TableHead>
                <TableHead>Cidade</TableHead>
                <TableHead>Ativo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {carregandoClientes ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center">
                    Carregando clientes...
                  </TableCell>
                </TableRow>
              ) : clientes.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center">
                    Nenhum cliente cadastrado
                  </TableCell>
                </TableRow>
              ) : (
                getClientesFiltrados().map((cliente) => (
                  <TableRow key={cliente.id}>
                    <TableCell>{cliente.nome_razao_social}</TableCell>
                    <TableCell>{cliente.email}</TableCell>
                    <TableCell>{cliente.telefone}</TableCell>
                    <TableCell>{cliente.documento}</TableCell>
                    <TableCell>{cliente.cidade}</TableCell>
                    <TableCell>{cliente.ativo ? "Sim" : "Não"}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
      {/*Lista de clientes cadastrados no sistema*/}
    </>
  );
}
