"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Circle,
  Download,
  Hash,
  FileText,
  FileKey2,
  Loader2,
  PlugZap,
  Save,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { useSessao } from "@/lib/empresa-context";
import { temRecurso } from "@/lib/assinatura";
import { createClient } from "@/lib/supabase/client";
import { formatarData, formatarMoeda, mascaraCpfCnpj } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { NotaAcoes, NotaEventos, NotaStatusBadge } from "@/components/nota-acoes";
import { GuiaCertificadoA1 } from "@/components/guia-certificado-a1";
import { EventoNfeDialog, type NotaParaEvento, type TipoEventoNfe } from "@/components/evento-nfe-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Certificado = {
  titular: string;
  cnpj: string;
  emissor: string | null;
  valido_de: string;
  valido_ate: string;
  atualizado_em: string;
  dias_restantes: number; // calculado no servidor
};

type Consulta = {
  id: number;
  servico: string;
  ambiente: number;
  sucesso: boolean;
  c_stat: string | null;
  x_motivo: string | null;
  tempo_ms: number | null;
  criado_em: string;
};

export type DadosFiscais = {
  empresa: {
    id: string;
    razao_social: string;
    cnpj: string;
    estado: string;
    ambiente_nfe: number;
    serie_nfe: number;
    proxima_nfe: number;
    proxima_nfe_homologacao: number;
  };
  certificado: Certificado | null;
  consultas: Consulta[];
  notas: {
    id: number;
    numero: number;
    serie: number;
    simulacao: boolean;
    status: string;
    valor_total: number;
    criado_em: string;
    pedidos: { numero_pedido: number; clientes: { nome_razao_social: string } | null } | null;
    nfe_eventos: { id: number; tipo: string; sequencia: number; status: string; simulacao: boolean }[];
  }[];
  inutilizacoes: {
    id: number;
    serie: number;
    numero_inicial: number;
    numero_final: number;
    justificativa: string;
    status: string;
    c_stat: string | null;
    x_motivo: string | null;
    protocolo: string | null;
    simulacao: boolean;
    criado_em: string;
  }[];
};

const UFS_SUPORTADAS = ["PR"];

function dataHora(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function TituloCard({ icone, titulo, descricao }: { icone: React.ReactNode; titulo: string; descricao: string }) {
  return (
    <CardHeader className="flex-row items-start gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary [&_svg]:size-4.5">
        {icone}
      </span>
      <div>
        <h2 className="font-semibold">{titulo}</h2>
        <p className="text-sm text-muted-foreground">{descricao}</p>
      </div>
    </CardHeader>
  );
}

// ---------- Certificado A1 ----------
function CardCertificado({ certificado }: { certificado: Certificado | null }) {
  const router = useRouter();
  const inputArquivo = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [senha, setSenha] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [trocando, setTrocando] = useState(!certificado);

  const diasRestantes = certificado?.dias_restantes ?? 0;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!arquivo) return;
    setEnviando(true);
    const dados = new FormData();
    dados.append("arquivo", arquivo);
    dados.append("senha", senha);
    const resposta = await fetch("/api/fiscal/certificado", { method: "POST", body: dados });
    const json = await resposta.json().catch(() => ({}));
    setEnviando(false);

    if (!resposta.ok) {
      toast.error(json.error ?? "Não foi possível enviar o certificado.");
      return;
    }
    toast.success("Certificado digital cadastrado.", { description: json.certificado?.titular });
    setArquivo(null);
    setSenha("");
    setTrocando(false);
    if (inputArquivo.current) inputArquivo.current.value = "";
    router.refresh();
  }

  return (
    <Card>
      <TituloCard
        icone={<FileKey2 />}
        titulo="Certificado digital A1"
        descricao="e-CNPJ da empresa, usado para assinar as notas e se identificar na SEFAZ."
      />
      <CardContent className="mt-4 space-y-4">
        {certificado && (
          <div className="space-y-2 rounded-xl border p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">Situação</span>
              {diasRestantes < 0 ? (
                <Badge variant="destructive">Vencido</Badge>
              ) : diasRestantes <= 30 ? (
                <Badge variant="warning">Vence em {diasRestantes} dias</Badge>
              ) : (
                <Badge variant="success">Válido</Badge>
              )}
            </div>
            <p className="break-words text-muted-foreground">{certificado.titular}</p>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
              <dt className="text-muted-foreground">CNPJ</dt>
              <dd className="text-right tabular-nums">{mascaraCpfCnpj(certificado.cnpj)}</dd>
              <dt className="text-muted-foreground">Validade</dt>
              <dd className="text-right tabular-nums">
                {formatarData(certificado.valido_de)} a {formatarData(certificado.valido_ate)}
              </dd>
              {certificado.emissor && (
                <>
                  <dt className="text-muted-foreground">Emissor</dt>
                  <dd className="truncate text-right" title={certificado.emissor}>{certificado.emissor}</dd>
                </>
              )}
            </dl>
          </div>
        )}

        {(trocando || !certificado || diasRestantes <= 30) && <GuiaCertificadoA1 aberto={!certificado} />}

        {trocando ? (
          <form onSubmit={enviar} className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="arquivo">Arquivo (.pfx ou .p12)</Label>
              <Input
                id="arquivo"
                ref={inputArquivo}
                type="file"
                accept=".pfx,.p12,application/x-pkcs12"
                onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
                className="pt-1.5"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="senha_cert">Senha do certificado</Label>
              <Input
                id="senha_cert"
                type="password"
                autoComplete="off"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                required
              />
            </div>
            <p className="text-xs text-muted-foreground">
              O arquivo e a senha são guardados criptografados e só são usados pelo servidor para falar com a SEFAZ.
            </p>
            <div className="flex gap-2">
              {certificado && (
                <Button type="button" variant="outline" onClick={() => setTrocando(false)}>
                  Cancelar
                </Button>
              )}
              <Button type="submit" className="flex-1" disabled={enviando || !arquivo || !senha}>
                {enviando ? <Loader2 className="animate-spin" /> : <Upload />}
                {certificado ? "Substituir certificado" : "Enviar certificado"}
              </Button>
            </div>
          </form>
        ) : (
          <Button variant="outline" className="w-full" onClick={() => setTrocando(true)}>
            <Upload />
            Substituir certificado
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

// ---------- Numeração ----------
function CardNumeracao({ empresa }: { empresa: DadosFiscais["empresa"] }) {
  const router = useRouter();
  const [serie, setSerie] = useState(String(empresa.serie_nfe));
  const [proxima, setProxima] = useState(String(empresa.proxima_nfe));
  const [salvando, setSalvando] = useState(false);
  const alterado = serie !== String(empresa.serie_nfe) || proxima !== String(empresa.proxima_nfe);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const s = Number(serie);
    const p = Number(proxima);
    if (!Number.isInteger(s) || s < 0 || s > 999 || !Number.isInteger(p) || p < 1 || p > 999_999_999) {
      toast.error("Série deve ser de 0 a 999 e o número de 1 a 999.999.999.");
      return;
    }
    setSalvando(true);
    const { error } = await createClient()
      .from("empresas")
      .update({ serie_nfe: s, proxima_nfe: p })
      .eq("id", empresa.id);
    setSalvando(false);
    if (error) {
      toast.error("Não foi possível salvar a numeração.", { description: error.message });
      return;
    }
    toast.success("Numeração atualizada.");
    router.refresh();
  }

  return (
    <Card>
      <TituloCard icone={<Save />} titulo="Numeração da NF-e" descricao="Série e próximo número a ser emitido." />
      <CardContent className="mt-4">
        <form onSubmit={salvar} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="serie">Série</Label>
              <Input id="serie" inputMode="numeric" value={serie} onChange={(e) => setSerie(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="proxima">Próximo número</Label>
              <Input id="proxima" inputMode="numeric" value={proxima} onChange={(e) => setProxima(e.target.value)} />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Se a empresa já emitia NF-e em outro sistema, continue a partir do último número usado.
          </p>
          <Button type="submit" variant="outline" className="w-full" disabled={!alterado || salvando}>
            {salvando && <Loader2 className="animate-spin" />}
            Salvar numeração
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

// ---------- Conexão com a SEFAZ ----------
function CardConexao({ dados }: { dados: DadosFiscais }) {
  const router = useRouter();
  const [testando, setTestando] = useState(false);
  const { empresa, certificado, consultas } = dados;
  const suportada = UFS_SUPORTADAS.includes(empresa.estado);
  const ultima = consultas[0];

  async function testar() {
    setTestando(true);
    const resposta = await fetch("/api/fiscal/status-servico", { method: "POST" });
    const json = await resposta.json().catch(() => ({}));
    setTestando(false);

    if (!resposta.ok) toast.error(json.error ?? "Falha ao consultar a SEFAZ.");
    else if (json.status?.emOperacao) toast.success(`SEFAZ-${empresa.estado}: ${json.status.xMotivo}`);
    else toast.warning(`SEFAZ-${empresa.estado} respondeu ${json.status?.cStat}: ${json.status?.xMotivo}`);
    router.refresh();
  }

  return (
    <Card>
      <TituloCard
        icone={<PlugZap />}
        titulo={`Conexão com a SEFAZ-${empresa.estado}`}
        descricao="Testa o certificado e a comunicação com o webservice de NF-e (consulta de status do serviço)."
      />
      <CardContent className="mt-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant={empresa.ambiente_nfe === 1 ? "destructive" : "warning"}>
            {empresa.ambiente_nfe === 1 ? "Produção" : "Homologação (testes)"}
          </Badge>
          <Badge variant="neutral">CNPJ {mascaraCpfCnpj(empresa.cnpj)}</Badge>
          <Badge variant="neutral">UF {empresa.estado}</Badge>
        </div>

        {!suportada ? (
          <p className="rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">
            Por enquanto a integração está disponível apenas para empresas do Paraná.
          </p>
        ) : (
          <div
            className={cn(
              "flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between",
              ultima?.sucesso && "border-success/30 bg-success/5",
              ultima && !ultima.sucesso && "border-destructive/30 bg-destructive/5"
            )}
          >
            <div className="flex items-start gap-3">
              {!ultima ? (
                <Circle className="mt-0.5 size-5 text-muted-foreground" />
              ) : ultima.sucesso ? (
                <CheckCircle2 className="mt-0.5 size-5 text-success" />
              ) : (
                <XCircle className="mt-0.5 size-5 text-destructive" />
              )}
              <div className="text-sm">
                <p className="font-medium">
                  {!ultima
                    ? "Nenhum teste realizado"
                    : ultima.sucesso
                      ? "Conectado à SEFAZ"
                      : "Falha na última tentativa"}
                </p>
                <p className="text-muted-foreground">
                  {ultima
                    ? `${ultima.c_stat ? `${ultima.c_stat} · ` : ""}${ultima.x_motivo ?? ""} · ${dataHora(ultima.criado_em)}`
                    : certificado
                      ? "Clique em testar para validar a conexão."
                      : "Cadastre o certificado A1 para começar."}
                </p>
              </div>
            </div>
            <Button onClick={testar} disabled={testando || !certificado} className="shrink-0">
              {testando ? <Loader2 className="animate-spin" /> : <PlugZap />}
              Testar conexão
            </Button>
          </div>
        )}

        {consultas.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Histórico</p>
            <ul className="divide-y rounded-xl border text-sm">
              {consultas.map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-3 py-2">
                  {c.sucesso ? (
                    <CheckCircle2 className="size-4 shrink-0 text-success" />
                  ) : (
                    <XCircle className="size-4 shrink-0 text-destructive" />
                  )}
                  <span className="min-w-0 flex-1 truncate" title={c.x_motivo ?? ""}>
                    {c.c_stat && <span className="mr-1.5 font-medium tabular-nums">{c.c_stat}</span>}
                    {c.x_motivo}
                  </span>
                  {c.tempo_ms != null && (
                    <span className="hidden text-xs text-muted-foreground tabular-nums sm:inline">{c.tempo_ms} ms</span>
                  )}
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{dataHora(c.criado_em)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ---------- Etapas ----------
function CardEtapas({ dados }: { dados: DadosFiscais }) {
  const vinculado = !!dados.certificado && dados.consultas.some((c) => c.sucesso);
  const etapas: { titulo: string; descricao: string; feito: boolean; parcial?: boolean }[] = [
    { titulo: "Vinculação com a SEFAZ-PR", descricao: "Certificado A1 e teste de conexão", feito: vinculado },
    {
      titulo: "Emissão em homologação",
      descricao: "Montagem, assinatura, validação e envio à SEFAZ com o certificado A1",
      feito: dados.notas.some((n) => !n.simulacao && n.status === "autorizada"),
      parcial: dados.notas.length > 0,
    },
    { titulo: "DANFE em PDF e XML", descricao: "DANFE gerado a partir do XML, com código de barras da chave", feito: true },
    {
      titulo: "Eventos",
      descricao: "Cancelamento, carta de correção e inutilização",
      feito:
        dados.notas.some((n) => (n.nfe_eventos ?? []).some((e) => !e.simulacao && e.status === "registrado")) ||
        dados.inutilizacoes.some((i) => !i.simulacao && i.status === "homologada"),
      parcial: dados.notas.some((n) => (n.nfe_eventos ?? []).length > 0) || dados.inutilizacoes.length > 0,
    },
    { titulo: "Produção", descricao: "Liberar emissão com validade jurídica", feito: false },
  ];

  return (
    <Card>
      <TituloCard icone={<ShieldCheck />} titulo="Etapas da integração" descricao="Roteiro até a emissão em produção." />
      <CardContent className="mt-4">
        <ol className="space-y-3">
          {etapas.map((etapa, i) => (
            <li key={etapa.titulo} className="flex gap-3">
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                  etapa.feito
                    ? "bg-success text-white"
                    : etapa.parcial
                      ? "bg-warning/20 text-warning-foreground"
                      : "bg-muted text-muted-foreground"
                )}
              >
                {etapa.feito ? <CheckCircle2 className="size-3.5" /> : i + 1}
              </span>
              <div className="text-sm">
                <p className={cn("font-medium", !etapa.feito && !etapa.parcial && i > 0 && "text-muted-foreground")}>
                  {etapa.titulo}
                  {etapa.parcial && <Badge variant="warning" className="ml-2">Em simulação</Badge>}
                </p>
                <p className="text-xs text-muted-foreground">{etapa.descricao}</p>
              </div>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

// ---------- Notas emitidas ----------
function CardNotas({ notas }: { notas: DadosFiscais["notas"] }) {
  const router = useRouter();
  const [evento, setEvento] = useState<{ nota: NotaParaEvento; tipo: TipoEventoNfe } | null>(null);
  return (
    <Card>
      <TituloCard icone={<FileText />} titulo="Notas emitidas" descricao="Últimas NF-e geradas (faturar pelo detalhe do pedido)." />
      <CardContent className="mt-4">
        {notas.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            Nenhuma nota ainda. Abra um pedido finalizado e clique em “Faturar NF-e”.
          </p>
        ) : (
          <ul className="divide-y rounded-xl border text-sm">
            {notas.map((n) => (
              <li key={n.id} className="flex items-start gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    NF-e {n.numero}/{n.serie} · {n.pedidos?.clientes?.nome_razao_social ?? "—"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Pedido #{n.pedidos?.numero_pedido} · {dataHora(n.criado_em)}
                  </p>
                  <NotaEventos eventos={n.nfe_eventos ?? []} />
                </div>
                <NotaStatusBadge status={n.status} simulacao={n.simulacao} />
                <span className="hidden w-24 text-right tabular-nums sm:inline">{formatarMoeda(n.valor_total)}</span>
                <NotaAcoes id={n.id} status={n.status} onEvento={(tipo) => setEvento({ nota: n, tipo })} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      <EventoNfeDialog
        nota={evento?.nota ?? null}
        tipo={evento?.tipo ?? "cce"}
        onFechar={() => setEvento(null)}
        onRegistrado={() => router.refresh()}
      />
    </Card>
  );
}

// ---------- Inutilização de numeração ----------
function CardInutilizacao({ dados }: { dados: DadosFiscais }) {
  const router = useRouter();
  const { empresa, inutilizacoes, certificado } = dados;
  const proximo = empresa.ambiente_nfe === 1 ? empresa.proxima_nfe : empresa.proxima_nfe_homologacao;
  const podeEnviarSefaz = temRecurso(useSessao().recursos, "nfe_sefaz");
  const [modo, setModo] = useState<"sefaz" | "simulacao">(certificado && podeEnviarSefaz ? "sefaz" : "simulacao");
  const [serie, setSerie] = useState(String(empresa.serie_nfe));
  const [inicial, setInicial] = useState("");
  const [final, setFinal] = useState("");
  const [justificativa, setJustificativa] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function inutilizar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    const resposta = await fetch("/api/fiscal/inutilizacao", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        serie: Number(serie),
        numeroInicial: Number(inicial),
        numeroFinal: Number(final || inicial),
        justificativa,
        modo,
      }),
    });
    const json = await resposta.json().catch(() => ({}));
    setEnviando(false);
    if (!resposta.ok) {
      toast.error(json.error ?? "Não foi possível inutilizar.");
      return;
    }
    const r = json.inutilizacao;
    if (r.status === "homologada") toast.success(`Numeração ${r.numero_inicial} a ${r.numero_final} inutilizada.`);
    else toast.error(`SEFAZ: ${r.c_stat ?? ""} ${r.x_motivo ?? ""}`);
    setInicial("");
    setFinal("");
    setJustificativa("");
    router.refresh();
  }

  const tamanho = justificativa.trim().length;

  return (
    <Card>
      <TituloCard
        icone={<Hash />}
        titulo="Inutilizar numeração"
        descricao="Informa à SEFAZ números que foram pulados e nunca serão usados (ex.: falha antes do envio)."
      />
      <CardContent className="mt-4 space-y-4">
        <form onSubmit={inutilizar} className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label htmlFor="inut_serie">Série</Label>
              <Input id="inut_serie" inputMode="numeric" value={serie} onChange={(e) => setSerie(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="inut_ini">Nº inicial</Label>
              <Input id="inut_ini" inputMode="numeric" value={inicial} onChange={(e) => setInicial(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="inut_fim">Nº final</Label>
              <Input id="inut_fim" inputMode="numeric" value={final} onChange={(e) => setFinal(e.target.value)} placeholder={inicial || "igual"} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="inut_just">Justificativa</Label>
            <Input
              id="inut_just"
              value={justificativa}
              maxLength={255}
              onChange={(e) => setJustificativa(e.target.value)}
              placeholder="Ex.: Numeração pulada por falha de comunicação"
              required
            />
            <p className="text-xs text-muted-foreground">
              Mínimo 15 caracteres ({tamanho}/255). Só números menores que o próximo a emitir ({proximo}).
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex rounded-full bg-muted p-0.5 text-sm" role="radiogroup" aria-label="Modo">
              {(["sefaz", "simulacao"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={modo === m}
                  disabled={m === "sefaz" && (!certificado || !podeEnviarSefaz)}
                  title={m === "sefaz" && !podeEnviarSefaz ? "Disponível no plano Completo" : undefined}
                  onClick={() => setModo(m)}
                  className={cn(
                    "rounded-full px-3 py-1 text-muted-foreground disabled:opacity-40",
                    modo === m && "bg-background font-medium text-foreground shadow-xs"
                  )}
                >
                  {m === "sefaz" ? "Enviar à SEFAZ" : "Simular"}
                </button>
              ))}
            </div>
            <Button type="submit" variant="outline" disabled={enviando || !inicial || tamanho < 15}>
              {enviando ? <Loader2 className="animate-spin" /> : <Hash />}
              Inutilizar
            </Button>
          </div>
        </form>

        {inutilizacoes.length > 0 && (
          <ul className="divide-y rounded-xl border text-sm">
            {inutilizacoes.map((i) => (
              <li key={i.id} className="flex items-center gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="font-medium tabular-nums">
                    Série {i.serie} · nº {i.numero_inicial}
                    {i.numero_final !== i.numero_inicial && ` a ${i.numero_final}`}
                  </p>
                  <p className="truncate text-xs text-muted-foreground" title={i.x_motivo ?? ""}>
                    {i.c_stat && `${i.c_stat} - `}
                    {i.x_motivo} · {dataHora(i.criado_em)}
                  </p>
                </div>
                {i.simulacao && <Badge variant="warning">Simulação</Badge>}
                {i.status === "homologada" ? (
                  <Badge variant="success">Homologada</Badge>
                ) : i.status === "pendente" ? (
                  <Badge variant="warning">Pendente</Badge>
                ) : (
                  <Badge variant="destructive">Rejeitada</Badge>
                )}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title="XML"
                  aria-label="Baixar XML da inutilização"
                  nativeButton={false}
                  render={<a href={`/api/fiscal/documento/inutilizacao/${i.id}`} />}
                >
                  <Download />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function FiscalPainel({ dados }: { dados: DadosFiscais }) {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <CardConexao dados={dados} />
        <CardNotas notas={dados.notas} />
        <CardInutilizacao dados={dados} />
        <CardEtapas dados={dados} />
      </div>
      <div className="space-y-4">
        <CardCertificado certificado={dados.certificado} />
        <CardNumeracao empresa={dados.empresa} />
      </div>
    </div>
  );
}
