"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Package, Pencil, Plus, Power } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { useEmpresaAtiva, useSessao } from "@/lib/empresa-context";
import { formatarMoeda, parseDecimal, somenteDigitos } from "@/lib/format";
import { UNIDADES, type Produto } from "@/lib/tipos";
import { PageHeader } from "@/components/page-header";
import { ListToolbar } from "@/components/list-toolbar";
import { AtivoBadge } from "@/components/status-badge";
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

type Filtro = "todos" | "ativos" | "inativos";

type Form = {
  nome: string;
  descricao: string;
  preco: string;
  unidade: string;
  ncm: string;
  ativo: string;
};

const FORM_VAZIO: Form = { nome: "", descricao: "", preco: "", unidade: "UN", ncm: "", ativo: "true" };

export default function ProdutosPage() {
  const { empresaId } = useEmpresaAtiva();
  // Usuário comum só consulta; cadastro e edição ficam com os admins.
  const podeEditar = useSessao().papel !== "usuario_comum";
  const supabase = useMemo(() => createClient(), []);

  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");

  const [dialogAberto, setDialogAberto] = useState(false);
  const [editando, setEditando] = useState<Produto | null>(null);
  const [form, setForm] = useState<Form>(FORM_VAZIO);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    const { data, error } = await supabase
      .from("itens")
      .select("*")
      .eq("empresa_id", empresaId)
      .order("nome");

    if (error) toast.error("Não foi possível carregar os produtos.", { description: error.message });
    else setProdutos(data ?? []);
    setCarregando(false);
  }, [supabase, empresaId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- busca inicial
    carregar();
  }, [carregar]);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return produtos.filter((p) => {
      if (filtro === "ativos" && p.ativo === false) return false;
      if (filtro === "inativos" && p.ativo !== false) return false;
      if (!termo) return true;
      return [p.nome, p.descricao, p.ncm].some((v) => v?.toLowerCase().includes(termo));
    });
  }, [produtos, busca, filtro]);

  function abrirNovo() {
    setEditando(null);
    setForm(FORM_VAZIO);
    setDialogAberto(true);
  }

  function abrirEdicao(produto: Produto) {
    setEditando(produto);
    setForm({
      nome: produto.nome ?? "",
      descricao: produto.descricao ?? "",
      preco: produto.preco != null ? String(produto.preco).replace(".", ",") : "",
      unidade: produto.unidade ?? "UN",
      ncm: produto.ncm ?? "",
      ativo: produto.ativo === false ? "false" : "true",
    });
    setDialogAberto(true);
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const preco = parseDecimal(form.preco);
    if (!Number.isFinite(preco) || preco < 0) {
      toast.error("Informe um preço válido.");
      return;
    }

    setSalvando(true);
    const dados = {
      nome: form.nome.trim(),
      descricao: form.descricao.trim(),
      preco,
      unidade: form.unidade,
      ncm: somenteDigitos(form.ncm) || null,
      ativo: form.ativo === "true",
    };

    const { error } = editando
      ? await supabase.from("itens").update(dados).eq("id", editando.id)
      : await supabase.from("itens").insert({ ...dados, empresa_id: empresaId });

    setSalvando(false);

    if (error) {
      toast.error("Erro ao salvar o produto.", { description: error.message });
      return;
    }

    toast.success(editando ? "Produto atualizado." : "Produto cadastrado.");
    setDialogAberto(false);
    carregar();
  }

  async function alternarAtivo(produto: Produto) {
    const ativo = produto.ativo === false;
    const { error } = await supabase.from("itens").update({ ativo }).eq("id", produto.id);
    if (error) {
      toast.error("Não foi possível alterar o status.", { description: error.message });
      return;
    }
    toast.success(ativo ? "Produto ativado." : "Produto inativado.");
    carregar();
  }

  const set = (campo: keyof Form) => (valor: string) => setForm((f) => ({ ...f, [campo]: valor }));

  return (
    <>
      <PageHeader titulo="Produtos" descricao="Catálogo de produtos e serviços vendidos pela empresa.">
        {podeEditar && (
          <Button onClick={abrirNovo}>
            <Plus />
            Novo produto
          </Button>
        )}
      </PageHeader>

      <Card className="overflow-hidden">
        <ListToolbar
          busca={busca}
          onBusca={setBusca}
          placeholder="Buscar por nome, descrição ou NCM"
          filtro={filtro}
          onFiltro={setFiltro}
          filtros={[
            { valor: "todos", label: `Todos (${produtos.length})` },
            { valor: "ativos", label: "Ativos" },
            { valor: "inativos", label: "Inativos" },
          ]}
        />
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">Produto</TableHead>
              <TableHead>Unidade</TableHead>
              <TableHead>NCM</TableHead>
              <TableHead className="text-right">Preço</TableHead>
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
                icone={<Package />}
                titulo={produtos.length ? "Nenhum produto encontrado" : "Nenhum produto cadastrado"}
                descricao={produtos.length ? "Tente outra busca ou filtro." : podeEditar ? "Clique em “Novo produto” para começar." : "Peça a um administrador para cadastrar."}
              />
            ) : (
              filtrados.map((produto) => (
                <TableRow key={produto.id} className={produto.ativo === false ? "text-muted-foreground" : ""}>
                  <TableCell className="pl-4">
                    <p className="font-medium text-foreground">{produto.nome}</p>
                    {produto.descricao && (
                      <p className="max-w-xs truncate text-xs text-muted-foreground">{produto.descricao}</p>
                    )}
                  </TableCell>
                  <TableCell>{UNIDADES[produto.unidade ?? ""] ?? produto.unidade ?? "—"}</TableCell>
                  <TableCell className="tabular-nums">{produto.ncm || "—"}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{formatarMoeda(produto.preco)}</TableCell>
                  <TableCell>
                    <AtivoBadge ativo={produto.ativo} />
                  </TableCell>
                  {podeEditar && (
                    <TableCell className="pr-3">
                      <RowActions
                        acoes={[
                          { label: "Editar", icone: <Pencil />, onClick: () => abrirEdicao(produto) },
                          {
                            label: produto.ativo === false ? "Ativar" : "Inativar",
                            icone: <Power />,
                            onClick: () => alternarAtivo(produto),
                            destrutiva: produto.ativo !== false,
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
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editando ? "Editar produto" : "Novo produto"}</DialogTitle>
            <DialogDescription>
              {editando ? "Atualize as informações do produto." : "Adicione um novo produto ao catálogo."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={salvar} className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="nome">Nome *</Label>
                <Input id="nome" value={form.nome} onChange={(e) => set("nome")(e.target.value)} placeholder="Ex.: Coxinha de frango" required autoFocus />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="descricao">Descrição</Label>
                <Textarea id="descricao" rows={2} value={form.descricao} onChange={(e) => set("descricao")(e.target.value)} placeholder="Detalhes que ajudam a identificar o produto" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="preco">Preço (R$) *</Label>
                <Input id="preco" inputMode="decimal" value={form.preco} onChange={(e) => set("preco")(e.target.value)} placeholder="0,00" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="unidade">Unidade</Label>
                <SimpleSelect id="unidade" value={form.unidade} onChange={set("unidade")} opcoes={UNIDADES} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ncm">NCM</Label>
                <Input id="ncm" inputMode="numeric" maxLength={10} value={form.ncm} onChange={(e) => set("ncm")(e.target.value)} placeholder="0000.00.00" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ativo">Status</Label>
                <SimpleSelect id="ativo" value={form.ativo} onChange={set("ativo")} opcoes={{ true: "Ativo", false: "Inativo" }} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogAberto(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={salvando}>
                {salvando && <Loader2 className="animate-spin" />}
                {editando ? "Salvar alterações" : "Cadastrar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
