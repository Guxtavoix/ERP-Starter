"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Loader2, Pencil, Plus, Power, Search } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { avisoInscricao, buscarCep, buscarCnpj } from "@/lib/consultas";
import { mascaraCep, mascaraCpfCnpj, somenteDigitos } from "@/lib/format";
import { ESTADOS, REGIMES_TRIBUTARIOS, type Empresa } from "@/lib/tipos";
import { PageHeader } from "@/components/page-header";
import { ListToolbar } from "@/components/list-toolbar";
import { AtivoBadge } from "@/components/status-badge";
import { RowActions } from "@/components/row-actions";
import { SimpleSelect } from "@/components/simple-select";
import { Campo, Secao } from "@/components/form-layout";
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

type Filtro = "todos" | "ativas" | "inativas";

const FORM_VAZIO = {
  cnpj: "",
  razao_social: "",
  nome_fantasia: "",
  inscricao_estadual: "",
  regime_tributario: "Simples Nacional",
  cep: "",
  logradouro: "",
  numero: "",
  complemento: "",
  bairro: "",
  cidade: "",
  estado: "",
  codigo_municipio: "",
};

type Form = typeof FORM_VAZIO;

export function EmpresasLista() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");

  const [dialogAberto, setDialogAberto] = useState(false);
  const [editando, setEditando] = useState<Empresa | null>(null);
  const [form, setForm] = useState<Form>(FORM_VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [consultando, setConsultando] = useState(false);

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.from("empresas").select("*").order("razao_social");
    if (error) toast.error("Não foi possível carregar as empresas.", { description: error.message });
    else setEmpresas(data ?? []);
    setCarregando(false);
  }, [supabase]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- busca inicial
    carregar();
  }, [carregar]);

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const digitos = somenteDigitos(busca);
    return empresas.filter((e) => {
      if (filtro === "ativas" && !e.ativo) return false;
      if (filtro === "inativas" && e.ativo) return false;
      if (!termo) return true;
      return (
        [e.razao_social, e.nome_fantasia, e.cidade].some((v) => v?.toLowerCase().includes(termo)) ||
        (digitos.length > 0 && e.cnpj.includes(digitos))
      );
    });
  }, [empresas, busca, filtro]);

  const set = (campo: keyof Form) => (valor: string) => setForm((f) => ({ ...f, [campo]: valor }));

  function abrirNova() {
    setEditando(null);
    setForm(FORM_VAZIO);
    setDialogAberto(true);
  }

  function abrirEdicao(e: Empresa) {
    setEditando(e);
    setForm({
      cnpj: mascaraCpfCnpj(e.cnpj),
      razao_social: e.razao_social,
      nome_fantasia: e.nome_fantasia,
      inscricao_estadual: e.inscricao_estadual,
      regime_tributario: e.regime_tributario,
      cep: mascaraCep(e.cep),
      logradouro: e.logradouro,
      numero: e.numero,
      complemento: e.complemento ?? "",
      bairro: e.bairro,
      cidade: e.cidade,
      estado: e.estado,
      codigo_municipio: e.codigo_municipio ?? "",
    });
    setDialogAberto(true);
  }

  async function consultarCnpj() {
    setConsultando(true);
    try {
      const resultado = await buscarCnpj(form.cnpj);
      if (!resultado) {
        toast.error("CNPJ não encontrado.");
        return;
      }
      const { dados } = resultado;
      setForm((f) => ({
        ...f,
        razao_social: dados.nome_razao_social || f.razao_social,
        nome_fantasia: dados.nome_fantasia_apelido || f.nome_fantasia,
        inscricao_estadual: dados.inscricao_estadual || f.inscricao_estadual,
        cep: dados.cep || f.cep,
        logradouro: dados.logradouro || f.logradouro,
        numero: dados.numero || f.numero,
        complemento: dados.complemento || f.complemento,
        bairro: dados.bairro || f.bairro,
        cidade: dados.cidade || f.cidade,
        estado: dados.estado || f.estado,
        codigo_municipio: dados.codigo_municipio || f.codigo_municipio,
      }));
      const aviso = avisoInscricao(resultado);
      toast[aviso.tipo](aviso.texto);
    } catch {
      toast.error("Não foi possível consultar o CNPJ agora.");
    } finally {
      setConsultando(false);
    }
  }

  async function alterarCep(valor: string) {
    const cep = mascaraCep(valor);
    set("cep")(cep);
    if (somenteDigitos(cep).length !== 8) return;
    const endereco = await buscarCep(cep).catch(() => null);
    if (endereco) setForm((f) => ({ ...f, ...endereco }));
  }

  async function salvar(ev: React.FormEvent) {
    ev.preventDefault();
    const cnpj = somenteDigitos(form.cnpj);
    if (cnpj.length !== 14) {
      toast.error("CNPJ deve ter 14 dígitos.");
      return;
    }
    if (!form.estado) {
      toast.error("Selecione o estado.");
      return;
    }

    setSalvando(true);
    const dados = {
      ...form,
      cnpj,
      cep: somenteDigitos(form.cep),
      nome_fantasia: form.nome_fantasia.trim() || form.razao_social.trim(),
      inscricao_estadual: form.inscricao_estadual.trim() || "ISENTO",
      complemento: form.complemento.trim() || null,
      codigo_municipio: form.codigo_municipio || null,
    };

    const { error } = editando
      ? await supabase.from("empresas").update(dados).eq("id", editando.id)
      : await supabase.from("empresas").insert(dados);

    setSalvando(false);

    if (error) {
      toast.error("Erro ao salvar a empresa.", { description: error.message });
      return;
    }

    toast.success(editando ? "Empresa atualizada." : "Empresa cadastrada.");
    setDialogAberto(false);
    carregar();
    router.refresh(); // atualiza o seletor de empresa da sidebar
  }

  async function alternarAtivo(e: Empresa) {
    const { error } = await supabase.from("empresas").update({ ativo: !e.ativo }).eq("id", e.id);
    if (error) {
      toast.error("Não foi possível alterar o status.", { description: error.message });
      return;
    }
    toast.success(e.ativo ? "Empresa inativada." : "Empresa ativada.");
    carregar();
    router.refresh();
  }

  return (
    <>
      <PageHeader titulo="Empresas" descricao="Empresas que usam o sistema. Visível apenas para o admin master.">
        <Button onClick={abrirNova}>
          <Plus />
          Nova empresa
        </Button>
      </PageHeader>

      <Card className="overflow-hidden">
        <ListToolbar
          busca={busca}
          onBusca={setBusca}
          placeholder="Buscar por nome, CNPJ ou cidade"
          filtro={filtro}
          onFiltro={setFiltro}
          filtros={[
            { valor: "todos", label: `Todas (${empresas.length})` },
            { valor: "ativas", label: "Ativas" },
            { valor: "inativas", label: "Inativas" },
          ]}
        />
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">Empresa</TableHead>
              <TableHead>CNPJ</TableHead>
              <TableHead>Regime</TableHead>
              <TableHead>Cidade</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {carregando ? (
              <LinhasCarregando colunas={6} />
            ) : filtradas.length === 0 ? (
              <LinhaVazia
                colunas={6}
                icone={<Building2 />}
                titulo={empresas.length ? "Nenhuma empresa encontrada" : "Nenhuma empresa cadastrada"}
                descricao={empresas.length ? "Tente outra busca ou filtro." : "Clique em “Nova empresa” para começar."}
              />
            ) : (
              filtradas.map((e) => (
                <TableRow key={e.id} className={!e.ativo ? "text-muted-foreground" : ""}>
                  <TableCell className="pl-4">
                    <p className="font-medium text-foreground">{e.nome_fantasia || e.razao_social}</p>
                    {e.nome_fantasia && e.nome_fantasia !== e.razao_social && (
                      <p className="text-xs text-muted-foreground">{e.razao_social}</p>
                    )}
                  </TableCell>
                  <TableCell className="tabular-nums">{mascaraCpfCnpj(e.cnpj)}</TableCell>
                  <TableCell>{e.regime_tributario}</TableCell>
                  <TableCell>{e.cidade ? `${e.cidade}/${e.estado}` : "—"}</TableCell>
                  <TableCell>
                    <AtivoBadge ativo={e.ativo} />
                  </TableCell>
                  <TableCell className="pr-3">
                    <RowActions
                      acoes={[
                        { label: "Editar", icone: <Pencil />, onClick: () => abrirEdicao(e) },
                        { label: e.ativo ? "Inativar" : "Ativar", icone: <Power />, onClick: () => alternarAtivo(e), destrutiva: e.ativo },
                      ]}
                    />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={dialogAberto} onOpenChange={setDialogAberto}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editando ? "Editar empresa" : "Nova empresa"}</DialogTitle>
            <DialogDescription>Informe o CNPJ e clique na lupa para preencher os dados automaticamente.</DialogDescription>
          </DialogHeader>

          <form onSubmit={salvar} className="space-y-8">
            <Secao titulo="Dados da empresa">
              <Campo id="cnpj" label="CNPJ *">
                <div className="flex gap-2">
                  <Input
                    id="cnpj"
                    inputMode="numeric"
                    value={form.cnpj}
                    onChange={(e) => set("cnpj")(mascaraCpfCnpj(e.target.value))}
                    placeholder="00.000.000/0000-00"
                    maxLength={18}
                    required
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Buscar dados pelo CNPJ"
                    title="Buscar dados pelo CNPJ"
                    disabled={consultando || somenteDigitos(form.cnpj).length !== 14}
                    onClick={consultarCnpj}
                  >
                    {consultando ? <Loader2 className="animate-spin" /> : <Search />}
                  </Button>
                </div>
              </Campo>
              <Campo id="regime" label="Regime tributário">
                <SimpleSelect id="regime" value={form.regime_tributario} onChange={set("regime_tributario")} opcoes={REGIMES_TRIBUTARIOS} />
              </Campo>
              <Campo id="razao_social" label="Razão social *" className="sm:col-span-6">
                <Input id="razao_social" value={form.razao_social} onChange={(e) => set("razao_social")(e.target.value)} required />
              </Campo>
              <Campo id="nome_fantasia" label="Nome fantasia">
                <Input id="nome_fantasia" value={form.nome_fantasia} onChange={(e) => set("nome_fantasia")(e.target.value)} />
              </Campo>
              <Campo id="inscricao_estadual" label="Inscrição estadual">
                <Input id="inscricao_estadual" value={form.inscricao_estadual} onChange={(e) => set("inscricao_estadual")(e.target.value)} placeholder="ISENTO" />
              </Campo>
            </Secao>

            <Secao titulo="Endereço">
              <Campo id="cep" label="CEP *" className="sm:col-span-2">
                <Input id="cep" inputMode="numeric" value={form.cep} onChange={(e) => alterarCep(e.target.value)} placeholder="00000-000" required />
              </Campo>
              <Campo id="logradouro" label="Logradouro *" className="sm:col-span-4">
                <Input id="logradouro" value={form.logradouro} onChange={(e) => set("logradouro")(e.target.value)} required />
              </Campo>
              <Campo id="numero" label="Número *" className="sm:col-span-2">
                <Input id="numero" value={form.numero} onChange={(e) => set("numero")(e.target.value)} required />
              </Campo>
              <Campo id="complemento" label="Complemento" className="sm:col-span-4">
                <Input id="complemento" value={form.complemento} onChange={(e) => set("complemento")(e.target.value)} />
              </Campo>
              <Campo id="bairro" label="Bairro *" className="sm:col-span-2">
                <Input id="bairro" value={form.bairro} onChange={(e) => set("bairro")(e.target.value)} required />
              </Campo>
              <Campo id="cidade" label="Cidade *" className="sm:col-span-2">
                <Input id="cidade" value={form.cidade} onChange={(e) => set("cidade")(e.target.value)} required />
              </Campo>
              <Campo id="estado" label="Estado *" className="sm:col-span-2">
                <SimpleSelect id="estado" value={form.estado} onChange={set("estado")} opcoes={ESTADOS} placeholder="UF" />
              </Campo>
            </Secao>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogAberto(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={salvando}>
                {salvando && <Loader2 className="animate-spin" />}
                {editando ? "Salvar alterações" : "Cadastrar empresa"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
