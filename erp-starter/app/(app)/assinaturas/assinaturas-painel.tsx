"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, BadgeDollarSign, Building2, CircleCheck, History, Loader2, Pencil, Play, Plus, TrendingUp, Wallet } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatarDataSimples, formatarMoeda, mascaraCpfCnpj, parseDecimal } from "@/lib/format";
import {
  FASES,
  RECURSOS,
  FORMAS_PAGAMENTO_ASSINATURA,
  MESES_PERIODO,
  PERIODICIDADES,
  faseDe,
  precoPlano,
  valorAssinatura,
  type Assinatura,
  type FaseAssinatura,
  type Pagamento,
  type Periodicidade,
  type Plano,
  type Recurso,
} from "@/lib/assinatura";
import { PageHeader } from "@/components/page-header";
import { RowActions } from "@/components/row-actions";
import { SimpleSelect } from "@/components/simple-select";
import { Campo, Secao } from "@/components/form-layout";
import { LinhaVazia } from "@/components/table-states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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

export type EmpresaResumo = { id: string; razao_social: string; nome_fantasia: string | null; cnpj: string; ativo: boolean };

type Props = {
  hoje: string;
  empresas: EmpresaResumo[];
  planos: Plano[];
  assinaturas: Assinatura[];
  pagamentos: Pagamento[];
};

const VARIANTE_FASE: Record<FaseAssinatura, "success" | "warning" | "destructive"> = {
  ativa: "success",
  tolerancia: "warning",
  somente_leitura: "destructive",
  bloqueada: "destructive",
};

const nomeEmpresa = (e: EmpresaResumo) => e.nome_fantasia || e.razao_social;

// Diferença em dias entre duas datas "YYYY-MM-DD"
const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);

function somarMeses(iso: string, meses: number) {
  const [a, m, d] = iso.split("-").map(Number);
  const alvo = new Date(Date.UTC(a, m - 1 + meses, 1));
  const ultimoDia = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimoDia));
  return alvo.toISOString().slice(0, 10);
}

function somarDias(iso: string, dias: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

const decimal = (v: number) => Number(v).toFixed(2).replace(".", ",");

export function AssinaturasPainel({ hoje, empresas, planos, assinaturas, pagamentos }: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [pagando, setPagando] = useState<EmpresaResumo | null>(null);
  const [editando, setEditando] = useState<EmpresaResumo | null>(null);
  const [historico, setHistorico] = useState<EmpresaResumo | null>(null);
  const [plano, setPlano] = useState<Plano | "novo" | null>(null);

  const porEmpresa = useMemo(() => new Map(assinaturas.map((a) => [a.empresa_id, a])), [assinaturas]);
  const planoPorId = useMemo(() => new Map(planos.map((p) => [p.id, p])), [planos]);

  const linhas = empresas.map((e) => {
    const a = porEmpresa.get(e.id) ?? null;
    return { empresa: e, assinatura: a, fase: a ? faseDe(a, hoje) : null };
  });

  // Receita mensal recorrente: assinaturas pagas (fora do teste) e não bloqueadas, convertidas para mês.
  const mrr = linhas.reduce((t, l) => {
    if (!l.assinatura || l.assinatura.teste || l.fase === "bloqueada") return t;
    return t + Number(l.assinatura.valor) / MESES_PERIODO[l.assinatura.periodicidade];
  }, 0);
  const mesAtual = hoje.slice(0, 7);
  const recebidoMes = pagamentos.filter((p) => p.pago_em.startsWith(mesAtual)).reduce((t, p) => t + Number(p.valor), 0);
  const contar = (f: (l: (typeof linhas)[number]) => boolean) => linhas.filter(f).length;

  const indicadores = [
    { titulo: "Receita mensal recorrente", valor: formatarMoeda(mrr), icone: TrendingUp },
    { titulo: "Recebido neste mês", valor: formatarMoeda(recebidoMes), icone: Wallet },
    {
      titulo: "Em dia / em teste",
      valor: `${contar((l) => l.fase === "ativa" && !l.assinatura?.teste)} / ${contar((l) => l.fase === "ativa" && !!l.assinatura?.teste)}`,
      icone: CircleCheck,
    },
    {
      titulo: "Vencidas / bloqueadas",
      valor: `${contar((l) => l.fase === "tolerancia" || l.fase === "somente_leitura")} / ${contar((l) => l.fase === "bloqueada")}`,
      icone: Ban,
    },
  ];

  async function alternarSuspensao(e: EmpresaResumo, a: Assinatura) {
    const { error } = await supabase
      .from("assinaturas")
      .update({ suspensa: !a.suspensa, atualizado_em: new Date().toISOString() })
      .eq("empresa_id", e.id);
    if (error) {
      toast.error("Não foi possível alterar.", { description: error.message });
      return;
    }
    toast.success(a.suspensa ? `${nomeEmpresa(e)} reativada.` : `${nomeEmpresa(e)} suspensa.`);
    router.refresh();
  }

  return (
    <>
      <PageHeader
        titulo="Assinaturas"
        descricao="Planos, vencimentos e pagamentos das empresas. Vencida: 5 dias de tolerância, depois 30 dias somente leitura e então bloqueio."
      >
        <Button variant="outline" onClick={() => setPlano("novo")}>
          <Plus />
          Novo plano
        </Button>
      </PageHeader>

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

      <Card className="mt-4 overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">Empresa</TableHead>
              <TableHead>Plano</TableHead>
              <TableHead className="text-right">Valor</TableHead>
              <TableHead>Vencimento</TableHead>
              <TableHead>Situação</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {linhas.length === 0 && <LinhaVazia colunas={6} icone={<Building2 />} titulo="Nenhuma empresa cadastrada" descricao="Cadastre empresas na tela Empresas." />}
            {linhas.map(({ empresa: e, assinatura: a, fase }) => {
              const dias = a ? diasEntre(hoje, a.vence_em) : 0;
              return (
                <TableRow key={e.id}>
                  <TableCell className="pl-4">
                    <p className="font-medium">{nomeEmpresa(e)}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">{mascaraCpfCnpj(e.cnpj)}</p>
                  </TableCell>
                  <TableCell>
                    {a ? (
                      <>
                        <p>{(a.plano_id && planoPorId.get(a.plano_id)?.nome) || "—"}</p>
                        <p className="text-xs text-muted-foreground">
                          {PERIODICIDADES[a.periodicidade]}
                          {a.admins_extras + a.usuarios_extras > 0 && ` · +${a.admins_extras + a.usuarios_extras} acesso(s) extra(s)`}
                        </p>
                      </>
                    ) : (
                      <span className="text-muted-foreground">Sem assinatura</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{a ? formatarMoeda(a.valor) : "—"}</TableCell>
                  <TableCell>
                    {a ? (
                      <>
                        <p className="tabular-nums">{formatarDataSimples(a.vence_em)}</p>
                        <p className="text-xs text-muted-foreground">
                          {dias > 1 ? `em ${dias} dias` : dias === 1 ? "amanhã" : dias === 0 ? "hoje" : `há ${-dias} dias`}
                        </p>
                      </>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell>
                    {a && fase ? (
                      <span className="inline-flex flex-wrap gap-1">
                        <Badge variant={VARIANTE_FASE[fase]}>{a.suspensa ? "Suspensa" : FASES[fase]}</Badge>
                        {a.teste && <Badge variant="neutral">Teste</Badge>}
                      </span>
                    ) : (
                      <Badge variant="neutral">Liberada</Badge>
                    )}
                  </TableCell>
                  <TableCell className="pr-3">
                    <RowActions
                      acoes={[
                        ...(a
                          ? [{ label: "Registrar pagamento", icone: <BadgeDollarSign />, onClick: () => setPagando(e) }]
                          : []),
                        { label: a ? "Editar assinatura" : "Criar assinatura", icone: <Pencil />, onClick: () => setEditando(e) },
                        { label: "Pagamentos", icone: <History />, onClick: () => setHistorico(e) },
                        ...(a
                          ? [
                              a.suspensa
                                ? { label: "Reativar acesso", icone: <Play />, onClick: () => alternarSuspensao(e, a) }
                                : { label: "Suspender acesso", icone: <Ban />, onClick: () => alternarSuspensao(e, a), destrutiva: true },
                            ]
                          : []),
                      ]}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      <Card className="mt-4">
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Planos</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="mt-2 divide-y">
            {planos.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {p.nome} {!p.ativo && <Badge variant="neutral">Inativo</Badge>}
                  </p>
                  {p.descricao && <p className="text-xs text-muted-foreground">{p.descricao}</p>}
                  <p className="mt-1 flex flex-wrap gap-1">
                    {p.destaque && <Badge>Destaque no site</Badge>}
                    {p.recursos.map((r) => (
                      <Badge key={r} variant="neutral">
                        {RECURSOS[r]?.titulo ?? r}
                      </Badge>
                    ))}
                  </p>
                </div>
                <p className="text-sm tabular-nums text-muted-foreground">
                  {formatarMoeda(p.preco_mensal)}/mês · {formatarMoeda(p.preco_trimestral)}/trimestre ·{" "}
                  {formatarMoeda(p.preco_anual)}/ano
                </p>
                <Button variant="ghost" size="icon-sm" aria-label="Editar plano" onClick={() => setPlano(p)}>
                  <Pencil />
                </Button>
              </li>
            ))}
            {planos.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">Nenhum plano cadastrado.</li>}
          </ul>
        </CardContent>
      </Card>

      <PagamentoDialog
        empresa={pagando}
        assinatura={pagando ? (porEmpresa.get(pagando.id) ?? null) : null}
        planos={planos}
        hoje={hoje}
        onFechar={() => setPagando(null)}
      />
      <AssinaturaDialog
        empresa={editando}
        assinatura={editando ? (porEmpresa.get(editando.id) ?? null) : null}
        planos={planos}
        hoje={hoje}
        onFechar={() => setEditando(null)}
      />
      <HistoricoDialog
        empresa={historico}
        pagamentos={historico ? pagamentos.filter((p) => p.empresa_id === historico.id) : []}
        onFechar={() => setHistorico(null)}
      />
      <PlanoDialog plano={plano} onFechar={() => setPlano(null)} />
    </>
  );
}

// ---------- Registrar pagamento ----------
function PagamentoDialog({
  empresa,
  assinatura,
  planos,
  hoje,
  onFechar,
}: {
  empresa: EmpresaResumo | null;
  assinatura: Assinatura | null;
  planos: Plano[];
  hoje: string;
  onFechar: () => void;
}) {
  return (
    <Dialog open={!!empresa && !!assinatura} onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-lg">
        {empresa && assinatura && (
          <PagamentoForm key={empresa.id} empresa={empresa} assinatura={assinatura} planos={planos} hoje={hoje} onFechar={onFechar} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function PagamentoForm({
  empresa,
  assinatura,
  planos,
  hoje,
  onFechar,
}: {
  empresa: EmpresaResumo;
  assinatura: Assinatura;
  planos: Plano[];
  hoje: string;
  onFechar: () => void;
}) {
  const router = useRouter();
  const plano = planos.find((p) => p.id === assinatura.plano_id);
  const [periodicidade, setPeriodicidade] = useState<Periodicidade>(assinatura.periodicidade);
  const extras = assinatura.admins_extras + assinatura.usuarios_extras;
  const [valor, setValor] = useState(decimal(valorAssinatura(plano, assinatura.periodicidade, extras) || assinatura.valor));
  const [forma, setForma] = useState("pix");
  const [pagoEm, setPagoEm] = useState(hoje);
  const [observacoes, setObservacoes] = useState("");
  const [salvando, setSalvando] = useState(false);

  // Mesma regra do banco: pago dentro da tolerância mantém o ciclo; depois, recomeça na data do pagamento.
  const inicio = pagoEm && pagoEm <= somarDias(assinatura.vence_em, assinatura.dias_tolerancia) ? assinatura.vence_em : pagoEm;
  const novoVencimento = inicio ? somarMeses(inicio, MESES_PERIODO[periodicidade]) : "";

  function trocarPeriodicidade(p: string) {
    setPeriodicidade(p as Periodicidade);
    const preco = valorAssinatura(plano, p as Periodicidade, extras);
    if (preco) setValor(decimal(preco));
  }

  async function salvar(ev: React.FormEvent) {
    ev.preventDefault();
    const numero = parseDecimal(valor);
    if (!Number.isFinite(numero) || numero < 0) {
      toast.error("Informe um valor válido.");
      return;
    }
    setSalvando(true);
    const { error } = await createClient().rpc("registrar_pagamento_assinatura", {
      p_empresa_id: empresa.id,
      p_valor: numero,
      p_forma: forma,
      p_pago_em: pagoEm,
      p_periodicidade: periodicidade,
      p_observacoes: observacoes.trim() || null,
    });
    setSalvando(false);
    if (error) {
      toast.error("Não foi possível registrar o pagamento.", { description: error.message });
      return;
    }
    toast.success(`Pagamento registrado. ${nomeEmpresa(empresa)} vence em ${formatarDataSimples(novoVencimento)}.`);
    onFechar();
    router.refresh();
  }

  return (
    <form onSubmit={salvar} className="space-y-5">
      <DialogHeader>
        <DialogTitle>Registrar pagamento</DialogTitle>
        <DialogDescription>
          {nomeEmpresa(empresa)} · vence em {formatarDataSimples(assinatura.vence_em)}
        </DialogDescription>
      </DialogHeader>
      <Secao titulo="Pagamento">
        <Campo id="pag_periodo" label="Período pago">
          <SimpleSelect id="pag_periodo" value={periodicidade} onChange={trocarPeriodicidade} opcoes={PERIODICIDADES} />
        </Campo>
        <Campo id="pag_valor" label="Valor (R$)">
          <Input id="pag_valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} required />
        </Campo>
        <Campo id="pag_forma" label="Forma">
          <SimpleSelect id="pag_forma" value={forma} onChange={setForma} opcoes={FORMAS_PAGAMENTO_ASSINATURA} />
        </Campo>
        <Campo id="pag_data" label="Pago em">
          <Input id="pag_data" type="date" value={pagoEm} max={hoje} onChange={(e) => setPagoEm(e.target.value)} required />
        </Campo>
        <Campo id="pag_obs" label="Observações" className="sm:col-span-6">
          <Textarea id="pag_obs" rows={2} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} />
        </Campo>
      </Secao>
      {novoVencimento && (
        <p className="rounded-2xl bg-muted/60 p-3 text-sm">
          Período de {formatarDataSimples(inicio)} a <strong>{formatarDataSimples(novoVencimento)}</strong> (novo vencimento). O
          acesso é liberado na hora.
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onFechar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={salvando || !pagoEm}>
          {salvando ? <Loader2 className="animate-spin" /> : <BadgeDollarSign />}
          Registrar
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---------- Editar / criar assinatura ----------
function AssinaturaDialog({
  empresa,
  assinatura,
  planos,
  hoje,
  onFechar,
}: {
  empresa: EmpresaResumo | null;
  assinatura: Assinatura | null;
  planos: Plano[];
  hoje: string;
  onFechar: () => void;
}) {
  return (
    <Dialog open={!!empresa} onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {empresa && (
          <AssinaturaForm key={empresa.id} empresa={empresa} assinatura={assinatura} planos={planos} hoje={hoje} onFechar={onFechar} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function AssinaturaForm({
  empresa,
  assinatura: a,
  planos,
  hoje,
  onFechar,
}: {
  empresa: EmpresaResumo;
  assinatura: Assinatura | null;
  planos: Plano[];
  hoje: string;
  onFechar: () => void;
}) {
  const router = useRouter();
  const [planoId, setPlanoId] = useState(String(a?.plano_id ?? planos.find((p) => p.ativo)?.id ?? ""));
  const [periodicidade, setPeriodicidade] = useState<Periodicidade>(a?.periodicidade ?? "mensal");
  const [valor, setValor] = useState(
    decimal(a?.valor ?? precoPlano(planos.find((p) => String(p.id) === planoId), "mensal"))
  );
  const [venceEm, setVenceEm] = useState(a?.vence_em ?? somarDias(hoje, 14));
  const [teste, setTeste] = useState(a?.teste ?? true);
  const [tolerancia, setTolerancia] = useState(String(a?.dias_tolerancia ?? 5));
  const [leitura, setLeitura] = useState(String(a?.dias_somente_leitura ?? 30));
  const [adminsExtras, setAdminsExtras] = useState(String(a?.admins_extras ?? 0));
  const [usuariosExtras, setUsuariosExtras] = useState(String(a?.usuarios_extras ?? 0));
  const planoAtual = planos.find((p) => String(p.id) === planoId);
  const totalExtras = (Number(adminsExtras) || 0) + (Number(usuariosExtras) || 0);
  const [observacoes, setObservacoes] = useState(a?.observacoes ?? "");
  const [salvando, setSalvando] = useState(false);

  const opcoesPlanos = Object.fromEntries(planos.filter((p) => p.ativo || String(p.id) === planoId).map((p) => [String(p.id), p.nome]));

  function sugerirValor(id: string, per: Periodicidade, extras = totalExtras) {
    const preco = valorAssinatura(planos.find((p) => String(p.id) === id), per, extras);
    if (preco) setValor(decimal(preco));
  }

  async function salvar(ev: React.FormEvent) {
    ev.preventDefault();
    const numero = parseDecimal(valor);
    if (!Number.isFinite(numero) || numero < 0) {
      toast.error("Informe um valor válido.");
      return;
    }
    setSalvando(true);
    const { error } = await createClient()
      .from("assinaturas")
      .upsert({
        empresa_id: empresa.id,
        plano_id: planoId ? Number(planoId) : null,
        periodicidade,
        valor: numero,
        vence_em: venceEm,
        teste,
        dias_tolerancia: Number(tolerancia) || 0,
        dias_somente_leitura: Number(leitura) || 0,
        admins_extras: Number(adminsExtras) || 0,
        usuarios_extras: Number(usuariosExtras) || 0,
        observacoes: observacoes.trim() || null,
        atualizado_em: new Date().toISOString(),
      });
    setSalvando(false);
    if (error) {
      toast.error("Não foi possível salvar a assinatura.", { description: error.message });
      return;
    }
    toast.success("Assinatura salva.");
    onFechar();
    router.refresh();
  }

  return (
    <form onSubmit={salvar} className="space-y-5">
      <DialogHeader>
        <DialogTitle>{a ? "Editar assinatura" : "Criar assinatura"}</DialogTitle>
        <DialogDescription>
          {nomeEmpresa(empresa)}. Para pagamentos use &quot;Registrar pagamento&quot;: ele estende o vencimento e guarda o histórico.
        </DialogDescription>
      </DialogHeader>
      <Secao titulo="Plano">
        <Campo id="ass_plano" label="Plano">
          <SimpleSelect
            id="ass_plano"
            value={planoId}
            onChange={(v) => {
              setPlanoId(v);
              sugerirValor(v, periodicidade);
            }}
            opcoes={opcoesPlanos}
            placeholder="Selecione"
          />
        </Campo>
        <Campo id="ass_periodo" label="Periodicidade">
          <SimpleSelect
            id="ass_periodo"
            value={periodicidade}
            onChange={(v) => {
              setPeriodicidade(v as Periodicidade);
              sugerirValor(planoId, v as Periodicidade);
            }}
            opcoes={PERIODICIDADES}
          />
        </Campo>
        <Campo id="ass_valor" label="Valor por período (R$)">
          <Input id="ass_valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} required />
        </Campo>
        <Campo id="ass_vence" label="Vence em">
          <Input id="ass_vence" type="date" value={venceEm} onChange={(e) => setVenceEm(e.target.value)} required />
        </Campo>
      </Secao>
      <Secao titulo="Acessos extras">
        <p className="text-sm text-muted-foreground sm:col-span-6">
          O plano inclui {planoAtual?.limite_admins ?? 1} administrador e {planoAtual?.limite_usuarios ?? 3} usuários. Cada acesso
          extra soma {formatarMoeda(planoAtual?.preco_usuario_extra ?? 0)} por mês ao valor.
        </p>
        <Campo id="ass_adm_extra" label="Administradores extras">
          <Input
            id="ass_adm_extra"
            type="number"
            min={0}
            max={100}
            value={adminsExtras}
            onChange={(e) => {
              setAdminsExtras(e.target.value);
              sugerirValor(planoId, periodicidade, (Number(e.target.value) || 0) + (Number(usuariosExtras) || 0));
            }}
          />
        </Campo>
        <Campo id="ass_usr_extra" label="Usuários extras">
          <Input
            id="ass_usr_extra"
            type="number"
            min={0}
            max={100}
            value={usuariosExtras}
            onChange={(e) => {
              setUsuariosExtras(e.target.value);
              sugerirValor(planoId, periodicidade, (Number(adminsExtras) || 0) + (Number(e.target.value) || 0));
            }}
          />
        </Campo>
      </Secao>
      <Secao titulo="Inadimplência">
        <Campo id="ass_tol" label="Dias de tolerância">
          <Input id="ass_tol" type="number" min={0} max={60} value={tolerancia} onChange={(e) => setTolerancia(e.target.value)} />
        </Campo>
        <Campo id="ass_leit" label="Dias somente leitura">
          <Input id="ass_leit" type="number" min={0} max={365} value={leitura} onChange={(e) => setLeitura(e.target.value)} />
        </Campo>
        <label className="flex items-center gap-2 text-sm sm:col-span-6">
          <input type="checkbox" className="size-4 accent-primary" checked={teste} onChange={(e) => setTeste(e.target.checked)} />
          Período de teste (não entra na receita recorrente)
        </label>
        <Campo id="ass_obs" label="Observações" className="sm:col-span-6">
          <Textarea id="ass_obs" rows={2} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} />
        </Campo>
      </Secao>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onFechar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={salvando || !venceEm}>
          {salvando && <Loader2 className="animate-spin" />}
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---------- Histórico de pagamentos ----------
function HistoricoDialog({
  empresa,
  pagamentos,
  onFechar,
}: {
  empresa: EmpresaResumo | null;
  pagamentos: Pagamento[];
  onFechar: () => void;
}) {
  return (
    <Dialog open={!!empresa} onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Pagamentos</DialogTitle>
          <DialogDescription>{empresa && nomeEmpresa(empresa)}</DialogDescription>
        </DialogHeader>
        {pagamentos.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Nenhum pagamento registrado.</p>
        ) : (
          <ul className="divide-y rounded-xl border text-sm">
            {pagamentos.map((p) => (
              <li key={p.id} className="flex items-start gap-3 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="font-medium tabular-nums">
                    {formatarMoeda(p.valor)} · {FORMAS_PAGAMENTO_ASSINATURA[p.forma] ?? p.forma}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    Pago em {formatarDataSimples(p.pago_em)} · {PERIODICIDADES[p.periodicidade]}:{" "}
                    {formatarDataSimples(p.referencia_inicio)} a {formatarDataSimples(p.referencia_fim)}
                  </p>
                  {p.observacoes && <p className="mt-1 text-xs text-muted-foreground">{p.observacoes}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
        <DialogFooter>
          <Button onClick={onFechar}>Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Plano ----------
function PlanoDialog({ plano, onFechar }: { plano: Plano | "novo" | null; onFechar: () => void }) {
  return (
    <Dialog open={!!plano} onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {plano && <PlanoForm key={plano === "novo" ? "novo" : plano.id} plano={plano === "novo" ? null : plano} onFechar={onFechar} />}
      </DialogContent>
    </Dialog>
  );
}

function PlanoForm({ plano, onFechar }: { plano: Plano | null; onFechar: () => void }) {
  const router = useRouter();
  const [nome, setNome] = useState(plano?.nome ?? "");
  const [descricao, setDescricao] = useState(plano?.descricao ?? "");
  const [mensal, setMensal] = useState(plano ? decimal(plano.preco_mensal) : "");
  const [trimestral, setTrimestral] = useState(plano ? decimal(plano.preco_trimestral) : "");
  const [anual, setAnual] = useState(plano ? decimal(plano.preco_anual) : "");
  const [limiteAdmins, setLimiteAdmins] = useState(String(plano?.limite_admins ?? 1));
  const [limiteUsuarios, setLimiteUsuarios] = useState(String(plano?.limite_usuarios ?? 3));
  const [precoExtra, setPrecoExtra] = useState(plano ? decimal(plano.preco_usuario_extra) : "19,90");
  const [ativo, setAtivo] = useState(plano?.ativo ?? true);
  const [recursos, setRecursos] = useState<Recurso[]>(plano?.recursos ?? []);
  const [destaque, setDestaque] = useState(plano?.destaque ?? false);

  const alternarRecurso = (r: Recurso) =>
    setRecursos((atual) => (atual.includes(r) ? atual.filter((x) => x !== r) : [...atual, r]));
  const [salvando, setSalvando] = useState(false);

  const m = parseDecimal(mensal);
  const desconto = (total: string, meses: number) => {
    const t = parseDecimal(total);
    if (!(m > 0) || !(t > 0)) return null;
    const pct = Math.round((1 - t / (m * meses)) * 100);
    return pct > 0 ? `${pct}% de desconto` : null;
  };

  async function salvar(ev: React.FormEvent) {
    ev.preventDefault();
    const precos = [parseDecimal(mensal), parseDecimal(trimestral), parseDecimal(anual)];
    if (precos.some((p) => !Number.isFinite(p) || p < 0)) {
      toast.error("Informe os três preços.");
      return;
    }
    setSalvando(true);
    const dados = {
      nome: nome.trim(),
      descricao: descricao.trim() || null,
      preco_mensal: precos[0],
      preco_trimestral: precos[1],
      preco_anual: precos[2],
      limite_admins: Math.max(0, Number(limiteAdmins) || 0),
      limite_usuarios: Math.max(0, Number(limiteUsuarios) || 0),
      preco_usuario_extra: Number.isFinite(parseDecimal(precoExtra)) ? parseDecimal(precoExtra) : 0,
      ativo,
      recursos,
      destaque,
    };
    const supabase = createClient();
    const { error } = plano
      ? await supabase.from("planos").update(dados).eq("id", plano.id)
      : await supabase.from("planos").insert(dados);
    setSalvando(false);
    if (error) {
      toast.error("Não foi possível salvar o plano.", { description: error.message });
      return;
    }
    toast.success("Plano salvo.");
    onFechar();
    router.refresh();
  }

  return (
    <form onSubmit={salvar} className="space-y-5">
      <DialogHeader>
        <DialogTitle>{plano ? "Editar plano" : "Novo plano"}</DialogTitle>
        <DialogDescription>Mudar o preço não altera assinaturas já contratadas.</DialogDescription>
      </DialogHeader>
      <Secao titulo="Plano">
        <Campo id="pl_nome" label="Nome *" className="sm:col-span-6">
          <Input id="pl_nome" value={nome} onChange={(e) => setNome(e.target.value)} required />
        </Campo>
        <Campo id="pl_desc" label="Descrição" className="sm:col-span-6">
          <Input id="pl_desc" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
        </Campo>
        <Campo id="pl_mensal" label="Mensal (R$)" className="sm:col-span-2">
          <Input id="pl_mensal" inputMode="decimal" value={mensal} onChange={(e) => setMensal(e.target.value)} required />
        </Campo>
        <Campo id="pl_tri" label="Trimestral (R$)" className="sm:col-span-2">
          <Input id="pl_tri" inputMode="decimal" value={trimestral} onChange={(e) => setTrimestral(e.target.value)} required />
          <p className="text-xs text-muted-foreground">{desconto(trimestral, 3)}</p>
        </Campo>
        <Campo id="pl_anual" label="Anual (R$)" className="sm:col-span-2">
          <Input id="pl_anual" inputMode="decimal" value={anual} onChange={(e) => setAnual(e.target.value)} required />
          <p className="text-xs text-muted-foreground">{desconto(anual, 12)}</p>
        </Campo>
        <label className="flex items-center gap-2 text-sm sm:col-span-6">
          <input type="checkbox" className="size-4 accent-primary" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />
          Disponível para novas assinaturas
        </label>
        <label className="flex items-center gap-2 text-sm sm:col-span-6">
          <input type="checkbox" className="size-4 accent-primary" checked={destaque} onChange={(e) => setDestaque(e.target.checked)} />
          Destacar como recomendado no site
        </label>
      </Secao>
      <Secao titulo="Acessos incluídos">
        <Campo id="pl_lim_adm" label="Administradores" className="sm:col-span-2">
          <Input id="pl_lim_adm" type="number" min={0} value={limiteAdmins} onChange={(e) => setLimiteAdmins(e.target.value)} />
        </Campo>
        <Campo id="pl_lim_usr" label="Usuários" className="sm:col-span-2">
          <Input id="pl_lim_usr" type="number" min={0} value={limiteUsuarios} onChange={(e) => setLimiteUsuarios(e.target.value)} />
        </Campo>
        <Campo id="pl_extra" label="Acesso extra (R$/mês)" className="sm:col-span-2">
          <Input id="pl_extra" inputMode="decimal" value={precoExtra} onChange={(e) => setPrecoExtra(e.target.value)} />
        </Campo>
      </Secao>
      <Secao titulo="Recursos do plano">
        <p className="text-sm text-muted-foreground sm:col-span-6">
          Clientes, produtos, pedidos, kanban e painel estão em todos os planos. Marque o que este plano libera a mais.
        </p>
        {(Object.keys(RECURSOS) as Recurso[]).map((r) => (
          <label key={r} className="flex items-start gap-2 text-sm sm:col-span-6">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-primary"
              checked={recursos.includes(r)}
              onChange={() => alternarRecurso(r)}
            />
            <span>
              <span className="font-medium">{RECURSOS[r].titulo}</span>
              {!RECURSOS[r].disponivel && <span className="text-muted-foreground"> (em construção)</span>}
              <span className="block text-xs text-muted-foreground">{RECURSOS[r].descricao}</span>
            </span>
          </label>
        ))}
      </Secao>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onFechar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={salvando || !nome.trim()}>
          {salvando && <Loader2 className="animate-spin" />}
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}
