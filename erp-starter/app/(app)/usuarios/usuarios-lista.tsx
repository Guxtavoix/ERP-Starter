"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, KeyRound, Loader2, Pencil, Plus, Power, RefreshCw, UserCog } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { useSessao } from "@/lib/empresa-context";
import { formatarData, formatarMoeda } from "@/lib/format";
import type { LimitesEmpresa } from "@/lib/assinatura";
import { PAPEIS, type Papel } from "@/lib/papeis";
import { gerarSenha, gerenciarUsuario } from "@/lib/usuarios-api";
import type { Usuario } from "@/lib/tipos";
import { PageHeader } from "@/components/page-header";
import { ListToolbar } from "@/components/list-toolbar";
import { AtivoBadge } from "@/components/status-badge";
import { RowActions } from "@/components/row-actions";
import { SimpleSelect } from "@/components/simple-select";
import { Campo, Secao } from "@/components/form-layout";
import { LinhaVazia, LinhasCarregando } from "@/components/table-states";
import { Badge } from "@/components/ui/badge";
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

const VARIANTE_PAPEL = { admin_erp: "default", admin_empresa: "warning", usuario_comum: "neutral" } as const;

const FORM_VAZIO = { nome: "", email: "", senha: "", role: "usuario_comum" as Papel, empresa_id: "" };

function CampoSenha({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex gap-2">
      <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} minLength={8} required className="font-mono" />
      <Button type="button" variant="outline" size="icon" title="Gerar senha" aria-label="Gerar senha" onClick={() => onChange(gerarSenha())}>
        <RefreshCw />
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon"
        title="Copiar senha"
        aria-label="Copiar senha"
        disabled={!value}
        onClick={() => navigator.clipboard.writeText(value).then(() => toast.success("Senha copiada."))}
      >
        <Copy />
      </Button>
    </div>
  );
}

export function UsuariosLista() {
  const sessao = useSessao();
  const supabase = useMemo(() => createClient(), []);
  const ehMaster = sessao.papel === "admin_erp";

  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [filtroEmpresa, setFiltroEmpresa] = useState("todas");

  const [dialogAberto, setDialogAberto] = useState(false);
  const [editando, setEditando] = useState<Usuario | null>(null);
  const [form, setForm] = useState(FORM_VAZIO);
  const [salvando, setSalvando] = useState(false);

  // Acessos do plano: da empresa ativa (faixa no topo) e da empresa escolhida no formulário
  const [limites, setLimites] = useState<LimitesEmpresa | null>(null);
  const [limitesForm, setLimitesForm] = useState<LimitesEmpresa | null>(null);

  const [senhaDe, setSenhaDe] = useState<Usuario | null>(null);
  const [novaSenha, setNovaSenha] = useState("");

  const carregar = useCallback(async () => {
    const { data, error } = await supabase
      .from("usuarios")
      .select("*, empresas(nome_fantasia, razao_social)")
      .order("nome");
    if (error) toast.error("Não foi possível carregar os usuários.", { description: error.message });
    else setUsuarios((data as Usuario[]) ?? []);
    if (sessao.empresaId) {
      const { data: lim } = await supabase.rpc("meus_limites", { p_empresa: sessao.empresaId });
      setLimites((lim as LimitesEmpresa | null) ?? null);
    }
    setCarregando(false);
  }, [supabase, sessao.empresaId]);

  // Limites da empresa do formulário (o admin master pode criar para outra empresa)
  useEffect(() => {
    if (!dialogAberto || !form.empresa_id) return;
    let ativo = true;
    supabase.rpc("meus_limites", { p_empresa: form.empresa_id }).then(({ data }) => {
      if (ativo) setLimitesForm((data as LimitesEmpresa | null) ?? null);
    });
    return () => {
      ativo = false;
    };
  }, [supabase, dialogAberto, form.empresa_id, usuarios]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- busca inicial
    carregar();
  }, [carregar]);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return usuarios.filter((u) => {
      if (filtro === "ativos" && !u.ativo) return false;
      if (filtro === "inativos" && u.ativo) return false;
      if (filtroEmpresa === "master" && u.role !== "admin_erp") return false;
      if (filtroEmpresa !== "todas" && filtroEmpresa !== "master" && u.empresa_id !== filtroEmpresa) return false;
      if (!termo) return true;
      return [u.nome, u.email].some((v) => v?.toLowerCase().includes(termo));
    });
  }, [usuarios, busca, filtro, filtroEmpresa]);

  // admin da empresa não pode criar admin master
  const opcoesPapel: Record<string, string> = ehMaster
    ? PAPEIS
    : { admin_empresa: PAPEIS.admin_empresa, usuario_comum: PAPEIS.usuario_comum };
  const opcoesEmpresa = Object.fromEntries(sessao.empresas.map((e) => [e.id, e.nome]));

  function abrirNovo() {
    setEditando(null);
    setForm({ ...FORM_VAZIO, senha: gerarSenha(), empresa_id: sessao.empresaId ?? "" });
    setDialogAberto(true);
  }

  function abrirEdicao(u: Usuario) {
    setEditando(u);
    setForm({ nome: u.nome, email: u.email, senha: "", role: u.role, empresa_id: u.empresa_id ?? "" });
    setDialogAberto(true);
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const empresaId = form.role === "admin_erp" ? null : ehMaster ? form.empresa_id || null : sessao.empresaId;
    if (form.role !== "admin_erp" && !empresaId) {
      toast.error("Selecione a empresa do usuário.");
      return;
    }

    setSalvando(true);
    const erro = editando
      ? await gerenciarUsuario({
          acao: "atualizar",
          id: editando.id,
          nome: form.nome,
          ...(editando.id !== sessao.usuarioId ? { role: form.role, empresa_id: empresaId } : {}),
        })
      : await gerenciarUsuario({ acao: "criar", nome: form.nome, email: form.email, senha: form.senha, role: form.role, empresa_id: empresaId });
    setSalvando(false);

    if (erro) {
      toast.error(erro);
      return;
    }
    toast.success(editando ? "Usuário atualizado." : "Usuário criado.", {
      description: editando ? undefined : "Envie o e-mail e a senha temporária para a pessoa.",
    });
    setDialogAberto(false);
    carregar();
  }

  async function alternarAtivo(u: Usuario) {
    const erro = await gerenciarUsuario({ acao: "atualizar", id: u.id, ativo: !u.ativo });
    if (erro) {
      toast.error(erro);
      return;
    }
    toast.success(u.ativo ? "Usuário desativado: o login foi bloqueado." : "Usuário reativado.");
    carregar();
  }

  async function redefinirSenha(e: React.FormEvent) {
    e.preventDefault();
    if (!senhaDe) return;
    setSalvando(true);
    const erro = await gerenciarUsuario({ acao: "redefinir_senha", id: senhaDe.id, senha: novaSenha });
    setSalvando(false);
    if (erro) {
      toast.error(erro);
      return;
    }
    toast.success("Senha redefinida.");
    setSenhaDe(null);
  }

  const editandoProprio = editando?.id === sessao.usuarioId;

  // Ocupa uma vaga nova? (criar, ou trocar o papel de um usuário ativo)
  const precisaVaga = form.role !== "admin_erp" && (!editando || (editando.ativo && editando.role !== form.role));
  const limiteForm =
    limitesForm && form.role !== "admin_erp"
      ? form.role === "admin_empresa"
        ? { usados: limitesForm.admins_usados, limite: limitesForm.admins_limite, nome: "administrador(es)" }
        : { usados: limitesForm.usuarios_usados, limite: limitesForm.usuarios_limite, nome: "usuário(s)" }
      : null;
  const semVaga = precisaVaga && !!limiteForm && limiteForm.usados >= limiteForm.limite;
  const colunas = ehMaster ? 6 : 5;

  return (
    <>
      <PageHeader
        titulo="Usuários"
        descricao={ehMaster ? "Logins de todas as empresas e administradores master." : `Logins com acesso a ${sessao.empresaNome}.`}
      >
        <Button onClick={abrirNovo}>
          <Plus />
          Novo usuário
        </Button>
      </PageHeader>

      {limites && (
        <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border bg-card px-4 py-3 text-sm">
          <span>
            Administradores: <strong className="tabular-nums">{limites.admins_usados} de {limites.admins_limite}</strong>
          </span>
          <span>
            Usuários: <strong className="tabular-nums">{limites.usuarios_usados} de {limites.usuarios_limite}</strong>
          </span>
          <span className="text-muted-foreground">
            {ehMaster ? `Na empresa ativa (${sessao.empresaNome}). ` : ""}Acesso extra: {formatarMoeda(limites.preco_extra)} por mês cada.
            Usuários desativados não contam.
          </span>
        </div>
      )}

      <Card className="overflow-hidden">
        <ListToolbar
          busca={busca}
          onBusca={setBusca}
          placeholder="Buscar por nome ou e-mail"
          filtro={filtro}
          onFiltro={setFiltro}
          filtros={[
            { valor: "todos", label: `Todos (${usuarios.length})` },
            { valor: "ativos", label: "Ativos" },
            { valor: "inativos", label: "Inativos" },
          ]}
          extra={
            ehMaster && (
              <div className="w-full sm:w-56">
                <SimpleSelect
                  value={filtroEmpresa}
                  onChange={(v) => setFiltroEmpresa(v || "todas")}
                  opcoes={{ todas: "Todas as empresas", master: "Somente admin master", ...opcoesEmpresa }}
                />
              </div>
            )
          }
        />
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">Usuário</TableHead>
              <TableHead>Papel</TableHead>
              {ehMaster && <TableHead>Empresa</TableHead>}
              <TableHead>Criado em</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {carregando ? (
              <LinhasCarregando colunas={colunas + 1} />
            ) : filtrados.length === 0 ? (
              <LinhaVazia colunas={colunas + 1} icone={<UserCog />} titulo="Nenhum usuário encontrado" descricao="Tente outra busca ou filtro." />
            ) : (
              filtrados.map((u) => {
                const proprio = u.id === sessao.usuarioId;
                return (
                  <TableRow key={u.id} className={!u.ativo ? "text-muted-foreground" : ""}>
                    <TableCell className="pl-4">
                      <p className="font-medium text-foreground">
                        {u.nome}
                        {proprio && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(você)</span>}
                      </p>
                      <p className="text-xs text-muted-foreground">{u.email}</p>
                    </TableCell>
                    <TableCell>
                      <Badge variant={VARIANTE_PAPEL[u.role]}>{PAPEIS[u.role]}</Badge>
                    </TableCell>
                    {ehMaster && (
                      <TableCell>{u.empresas ? u.empresas.nome_fantasia || u.empresas.razao_social : "—"}</TableCell>
                    )}
                    <TableCell className="tabular-nums">{formatarData(u.created_at)}</TableCell>
                    <TableCell>
                      <AtivoBadge ativo={u.ativo} />
                    </TableCell>
                    <TableCell className="pr-3">
                      <RowActions
                        acoes={[
                          { label: "Editar", icone: <Pencil />, onClick: () => abrirEdicao(u) },
                          {
                            label: "Redefinir senha",
                            icone: <KeyRound />,
                            onClick: () => {
                              setNovaSenha(gerarSenha());
                              setSenhaDe(u);
                            },
                          },
                          ...(!proprio
                            ? [{ label: u.ativo ? "Desativar" : "Reativar", icone: <Power />, onClick: () => alternarAtivo(u), destrutiva: u.ativo }]
                            : []),
                        ]}
                      />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </Card>

      {/* ----- Criar / editar ----- */}
      <Dialog open={dialogAberto} onOpenChange={setDialogAberto}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editando ? "Editar usuário" : "Novo usuário"}</DialogTitle>
            <DialogDescription>
              {editando
                ? "O e-mail de login não pode ser alterado."
                : "O login é criado já confirmado. Repasse o e-mail e a senha temporária para a pessoa."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={salvar} className="space-y-6">
            <Secao titulo="Acesso">
              <Campo id="nome" label="Nome *" className="sm:col-span-6">
                <Input id="nome" value={form.nome} onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))} required autoFocus />
              </Campo>
              <Campo id="email" label="E-mail de login *" className="sm:col-span-6">
                <Input
                  id="email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  disabled={!!editando}
                  required
                />
              </Campo>
              {!editando && (
                <Campo id="senha" label="Senha temporária *" className="sm:col-span-6">
                  <CampoSenha id="senha" value={form.senha} onChange={(senha) => setForm((f) => ({ ...f, senha }))} />
                </Campo>
              )}
            </Secao>

            <Secao titulo="Permissão">
              <Campo id="role" label="Papel" className={ehMaster && form.role !== "admin_erp" ? "sm:col-span-3" : "sm:col-span-6"}>
                {editandoProprio ? (
                  <Input id="role" value={PAPEIS[form.role]} disabled />
                ) : (
                  <SimpleSelect id="role" value={form.role} onChange={(v) => setForm((f) => ({ ...f, role: v as Papel }))} opcoes={opcoesPapel} />
                )}
              </Campo>
              {ehMaster && form.role !== "admin_erp" && (
                <Campo id="empresa" label="Empresa *">
                  <SimpleSelect
                    id="empresa"
                    value={form.empresa_id}
                    onChange={(v) => setForm((f) => ({ ...f, empresa_id: v }))}
                    opcoes={opcoesEmpresa}
                    placeholder="Selecione"
                  />
                </Campo>
              )}
              <p className="text-xs text-muted-foreground sm:col-span-6">
                {form.role === "admin_erp" && "Acesso total: todas as empresas, usuários e configurações."}
                {form.role === "admin_empresa" && "Gerencia os dados e os usuários da própria empresa."}
                {form.role === "usuario_comum" && "Cadastra clientes, produtos e pedidos da empresa. Não gerencia usuários."}
              </p>
            </Secao>

            {semVaga && limiteForm && limitesForm && (
              <p role="alert" className="rounded-2xl border border-warning/40 bg-warning/10 p-3 text-sm">
                O plano desta empresa inclui {limiteForm.limite} {limiteForm.nome} e todos estão em uso. Desative alguém que não usa
                mais o sistema ou {ehMaster ? "adicione um acesso extra em Assinaturas" : "fale com o administrador do ERP para contratar um acesso extra"}{" "}
                ({formatarMoeda(limitesForm.preco_extra)} por mês).
              </p>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogAberto(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={salvando || semVaga}>
                {salvando && <Loader2 className="animate-spin" />}
                {editando ? "Salvar alterações" : "Criar usuário"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ----- Redefinir senha ----- */}
      <Dialog open={!!senhaDe} onOpenChange={(aberto) => !aberto && setSenhaDe(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Redefinir senha</DialogTitle>
            <DialogDescription>Nova senha para {senhaDe?.nome}. Copie e repasse para a pessoa.</DialogDescription>
          </DialogHeader>
          <form onSubmit={redefinirSenha} className="space-y-6">
            <CampoSenha id="nova_senha" value={novaSenha} onChange={setNovaSenha} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSenhaDe(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={salvando}>
                {salvando && <Loader2 className="animate-spin" />}
                Redefinir senha
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
