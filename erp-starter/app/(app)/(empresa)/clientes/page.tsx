"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Pencil, Plus, Power, Search, Users } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { useEmpresaAtiva, useSessao } from "@/lib/empresa-context";
import { avisoInscricao, buscarCep, buscarCnpj } from "@/lib/consultas";
import { mascaraCep, mascaraCpfCnpj, mascaraTelefone, somenteDigitos } from "@/lib/format";
import { ESTADOS, type Cliente } from "@/lib/tipos";
import { PageHeader } from "@/components/page-header";
import { Campo, Secao } from "@/components/form-layout";
import { ListToolbar } from "@/components/list-toolbar";
import { AtivoBadge } from "@/components/status-badge";
import { RowActions } from "@/components/row-actions";
import { SimpleSelect } from "@/components/simple-select";
import { LinhaVazia, LinhasCarregando } from "@/components/table-states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Filtro = "todos" | "ativos" | "inativos";

const FORM_VAZIO = {
  tipo_pessoa: "PJ",
  documento: "",
  nome_razao_social: "",
  nome_fantasia_apelido: "",
  inscricao_estadual: "",
  email: "",
  telefone: "",
  cep: "",
  logradouro: "",
  numero: "",
  complemento: "",
  bairro: "",
  cidade: "",
  estado: "",
  codigo_municipio: "",
  ativo: "true",
};

type Form = typeof FORM_VAZIO;

export default function ClientesPage() {
  const { empresaId } = useEmpresaAtiva();
  // Usuário comum só consulta; cadastro e edição ficam com os admins.
  const podeEditar = useSessao().papel !== "usuario_comum";
  const supabase = useMemo(() => createClient(), []);

  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("ativos");

  const [dialogAberto, setDialogAberto] = useState(false);
  const [editando, setEditando] = useState<Cliente | null>(null);
  const [form, setForm] = useState<Form>(FORM_VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [consultandoCnpj, setConsultandoCnpj] = useState(false);
  const [consultandoCep, setConsultandoCep] = useState(false);

  const carregar = useCallback(async () => {
    const { data, error } = await supabase
      .from("clientes")
      .select("*")
      .eq("empresa_id", empresaId)
      .order("nome_razao_social");

    if (error) toast.error("Não foi possível carregar os clientes.", { description: error.message });
    else setClientes(data ?? []);
    setCarregando(false);
  }, [supabase, empresaId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- busca inicial
    carregar();
  }, [carregar]);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const termoDigitos = somenteDigitos(busca);
    return clientes.filter((c) => {
      if (filtro === "ativos" && c.ativo === false) return false;
      if (filtro === "inativos" && c.ativo !== false) return false;
      if (!termo) return true;
      return (
        [c.nome_razao_social, c.nome_fantasia_apelido, c.email, c.cidade].some((v) => v?.toLowerCase().includes(termo)) ||
        (termoDigitos.length > 0 && somenteDigitos(c.documento ?? "").includes(termoDigitos))
      );
    });
  }, [clientes, busca, filtro]);

  const set = (campo: keyof Form) => (valor: string) => setForm((f) => ({ ...f, [campo]: valor }));

  function abrirNovo() {
    setEditando(null);
    setForm(FORM_VAZIO);
    setDialogAberto(true);
  }

  function abrirEdicao(c: Cliente) {
    setEditando(c);
    setForm({
      tipo_pessoa: c.tipo_pessoa || "PJ",
      documento: mascaraCpfCnpj(c.documento ?? ""),
      nome_razao_social: c.nome_razao_social ?? "",
      nome_fantasia_apelido: c.nome_fantasia_apelido ?? "",
      inscricao_estadual: c.inscricao_estadual ?? "",
      email: c.email ?? "",
      telefone: mascaraTelefone(c.telefone ?? ""),
      cep: mascaraCep(c.cep ?? ""),
      logradouro: c.logradouro ?? "",
      numero: c.numero ?? "",
      complemento: c.complemento ?? "",
      bairro: c.bairro ?? "",
      cidade: c.cidade ?? "",
      estado: c.estado ?? "",
      codigo_municipio: c.codigo_municipio ?? "",
      ativo: c.ativo === false ? "false" : "true",
    });
    setDialogAberto(true);
  }

  async function consultarCnpj() {
    setConsultandoCnpj(true);
    try {
      const resultado = await buscarCnpj(form.documento);
      if (!resultado) {
        toast.error("CNPJ não encontrado.");
        return;
      }
      // Preenche só o que veio da consulta, sem apagar o que o usuário já digitou.
      setForm((f) => {
        const novo = { ...f };
        for (const [campo, valor] of Object.entries(resultado.dados)) {
          if (valor) novo[campo as keyof Form] = valor;
        }
        return novo;
      });
      const aviso = avisoInscricao(resultado);
      toast[aviso.tipo](aviso.texto);
    } catch {
      toast.error("Não foi possível consultar o CNPJ agora.");
    } finally {
      setConsultandoCnpj(false);
    }
  }

  async function alterarCep(valor: string) {
    const cep = mascaraCep(valor);
    set("cep")(cep);
    if (somenteDigitos(cep).length !== 8) return;

    setConsultandoCep(true);
    try {
      const endereco = await buscarCep(cep);
      if (endereco) setForm((f) => ({ ...f, ...endereco }));
      else toast.error("CEP não encontrado.");
    } catch {
      toast.error("Não foi possível consultar o CEP agora.");
    } finally {
      setConsultandoCep(false);
    }
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const documento = somenteDigitos(form.documento);
    const tamanhoEsperado = form.tipo_pessoa === "PF" ? 11 : 14;
    if (documento.length !== tamanhoEsperado) {
      toast.error(form.tipo_pessoa === "PF" ? "CPF deve ter 11 dígitos." : "CNPJ deve ter 14 dígitos.");
      return;
    }

    setSalvando(true);
    const dados = {
      ...form,
      documento,
      telefone: somenteDigitos(form.telefone) || null,
      cep: somenteDigitos(form.cep) || null,
      email: form.email.trim() || null,
      inscricao_estadual: form.inscricao_estadual.trim() || null,
      ativo: form.ativo === "true",
    };

    const { error } = editando
      ? await supabase.from("clientes").update(dados).eq("id", editando.id)
      : await supabase.from("clientes").insert({ ...dados, empresa_id: empresaId });

    setSalvando(false);

    if (error) {
      toast.error("Erro ao salvar o cliente.", { description: error.message });
      return;
    }

    toast.success(editando ? "Cliente atualizado." : "Cliente cadastrado.");
    setDialogAberto(false);
    carregar();
  }

  async function alternarAtivo(c: Cliente) {
    const ativo = c.ativo === false;
    const { error } = await supabase.from("clientes").update({ ativo }).eq("id", c.id);
    if (error) {
      toast.error("Não foi possível alterar o status.", { description: error.message });
      return;
    }
    toast.success(ativo ? "Cliente ativado." : "Cliente inativado.");
    carregar();
  }

  const ehPJ = form.tipo_pessoa === "PJ";

  return (
    <>
      <PageHeader titulo="Clientes" descricao="Pessoas e empresas para quem você vende.">
        {podeEditar && (
          <Button onClick={abrirNovo}>
            <Plus />
            Novo cliente
          </Button>
        )}
      </PageHeader>

      <Card className="overflow-hidden">
        <ListToolbar
          busca={busca}
          onBusca={setBusca}
          placeholder="Buscar por nome, documento, e-mail ou cidade"
          filtro={filtro}
          onFiltro={setFiltro}
          filtros={[
            { valor: "todos", label: `Todos (${clientes.length})` },
            { valor: "ativos", label: "Ativos" },
            { valor: "inativos", label: "Inativos" },
          ]}
        />
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">Cliente</TableHead>
              <TableHead>Documento</TableHead>
              <TableHead>Contato</TableHead>
              <TableHead>Cidade</TableHead>
              <TableHead>Status</TableHead>
              {podeEditar && <TableHead className="w-12" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {carregando ? (
              <LinhasCarregando colunas={podeEditar ? 6 : 5} />
            ) : filtrados.length === 0 ? (
              <LinhaVazia
                colunas={podeEditar ? 6 : 5}
                icone={<Users />}
                titulo={clientes.length ? "Nenhum cliente encontrado" : "Nenhum cliente cadastrado"}
                descricao={clientes.length ? "Tente outra busca ou filtro." : podeEditar ? "Clique em “Novo cliente” para começar." : "Peça a um administrador para cadastrar."}
              />
            ) : (
              filtrados.map((c) => (
                <TableRow key={c.id} className={c.ativo === false ? "text-muted-foreground" : ""}>
                  <TableCell className="pl-4">
                    <p className="font-medium text-foreground">{c.nome_razao_social}</p>
                    {c.nome_fantasia_apelido && (
                      <p className="text-xs text-muted-foreground">{c.nome_fantasia_apelido}</p>
                    )}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    <span className="mr-1.5 text-xs text-muted-foreground">{c.tipo_pessoa}</span>
                    {c.documento ? mascaraCpfCnpj(c.documento) : "—"}
                  </TableCell>
                  <TableCell>
                    <p>{c.email || "—"}</p>
                    {c.telefone && <p className="text-xs text-muted-foreground tabular-nums">{mascaraTelefone(c.telefone)}</p>}
                  </TableCell>
                  <TableCell>{c.cidade ? `${c.cidade}${c.estado ? `/${c.estado}` : ""}` : "—"}</TableCell>
                  <TableCell>
                    <AtivoBadge ativo={c.ativo} />
                  </TableCell>
                  {podeEditar && (
                    <TableCell className="pr-3">
                      <RowActions
                        acoes={[
                          { label: "Editar", icone: <Pencil />, onClick: () => abrirEdicao(c) },
                          {
                            label: c.ativo === false ? "Ativar" : "Inativar",
                            icone: <Power />,
                            onClick: () => alternarAtivo(c),
                            destrutiva: c.ativo !== false,
                          },
                        ]}
                      />
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={dialogAberto} onOpenChange={setDialogAberto}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editando ? "Editar cliente" : "Novo cliente"}</DialogTitle>
            <DialogDescription>
              {ehPJ ? "Informe o CNPJ e clique na lupa para preencher os dados automaticamente." : "Preencha os dados do cliente."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={salvar} className="space-y-8">
            <Secao titulo="Identificação">
              <Campo id="tipo_pessoa" label="Tipo de pessoa" className="sm:col-span-2">
                <SimpleSelect
                  id="tipo_pessoa"
                  value={form.tipo_pessoa}
                  onChange={(v) => setForm((f) => ({ ...f, tipo_pessoa: v, documento: "" }))}
                  opcoes={{ PJ: "Pessoa jurídica", PF: "Pessoa física" }}
                />
              </Campo>
              <Campo id="documento" label={ehPJ ? "CNPJ *" : "CPF *"} className="sm:col-span-4">
                <div className="flex gap-2">
                  <Input
                    id="documento"
                    inputMode="numeric"
                    value={form.documento}
                    onChange={(e) => set("documento")(mascaraCpfCnpj(e.target.value))}
                    placeholder={ehPJ ? "00.000.000/0000-00" : "000.000.000-00"}
                    maxLength={ehPJ ? 18 : 14}
                    required
                  />
                  {ehPJ && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      title="Buscar dados pelo CNPJ"
                      aria-label="Buscar dados pelo CNPJ"
                      disabled={consultandoCnpj || somenteDigitos(form.documento).length !== 14}
                      onClick={consultarCnpj}
                    >
                      {consultandoCnpj ? <Loader2 className="animate-spin" /> : <Search />}
                    </Button>
                  )}
                </div>
              </Campo>
              <Campo id="nome_razao_social" label={ehPJ ? "Razão social *" : "Nome completo *"} className="sm:col-span-6">
                <Input id="nome_razao_social" value={form.nome_razao_social} onChange={(e) => set("nome_razao_social")(e.target.value)} required />
              </Campo>
              <Campo id="nome_fantasia_apelido" label={ehPJ ? "Nome fantasia" : "Apelido"} className="sm:col-span-3">
                <Input id="nome_fantasia_apelido" value={form.nome_fantasia_apelido} onChange={(e) => set("nome_fantasia_apelido")(e.target.value)} />
              </Campo>
              <Campo id="inscricao_estadual" label="Inscrição estadual">
                <Input id="inscricao_estadual" value={form.inscricao_estadual} onChange={(e) => set("inscricao_estadual")(e.target.value)} placeholder={ehPJ ? "" : "Isento"} />
              </Campo>
            </Secao>

            <Secao titulo="Contato">
              <Campo id="email" label="E-mail">
                <Input id="email" type="email" value={form.email} onChange={(e) => set("email")(e.target.value)} placeholder="cliente@email.com" />
              </Campo>
              <Campo id="telefone" label="Telefone">
                <Input id="telefone" type="tel" value={form.telefone} onChange={(e) => set("telefone")(mascaraTelefone(e.target.value))} placeholder="(11) 99999-9999" />
              </Campo>
            </Secao>

            <Secao titulo="Endereço">
              <Campo id="cep" label="CEP" className="sm:col-span-2">
                <div className="relative">
                  <Input id="cep" inputMode="numeric" value={form.cep} onChange={(e) => alterarCep(e.target.value)} placeholder="00000-000" />
                  {consultandoCep && <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
                </div>
              </Campo>
              <Campo id="logradouro" label="Logradouro" className="sm:col-span-4">
                <Input id="logradouro" value={form.logradouro} onChange={(e) => set("logradouro")(e.target.value)} />
              </Campo>
              <Campo id="numero" label="Número" className="sm:col-span-2">
                <Input id="numero" value={form.numero} onChange={(e) => set("numero")(e.target.value)} />
              </Campo>
              <Campo id="complemento" label="Complemento" className="sm:col-span-4">
                <Input id="complemento" value={form.complemento} onChange={(e) => set("complemento")(e.target.value)} placeholder="Apto, sala, bloco..." />
              </Campo>
              <Campo id="bairro" label="Bairro" className="sm:col-span-2">
                <Input id="bairro" value={form.bairro} onChange={(e) => set("bairro")(e.target.value)} />
              </Campo>
              <Campo id="cidade" label="Cidade" className="sm:col-span-2">
                <Input id="cidade" value={form.cidade} onChange={(e) => set("cidade")(e.target.value)} />
              </Campo>
              <Campo id="estado" label="Estado" className="sm:col-span-2">
                <SimpleSelect id="estado" value={form.estado} onChange={set("estado")} opcoes={ESTADOS} placeholder="UF" />
              </Campo>
            </Secao>

            {editando && (
              <Secao titulo="Situação">
                <Campo id="ativo" label="Status" className="sm:col-span-2">
                  <SimpleSelect id="ativo" value={form.ativo} onChange={set("ativo")} opcoes={{ true: "Ativo", false: "Inativo" }} />
                </Campo>
              </Secao>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogAberto(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={salvando}>
                {salvando && <Loader2 className="animate-spin" />}
                {editando ? "Salvar alterações" : "Cadastrar cliente"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
