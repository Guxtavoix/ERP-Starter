"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  FlaskConical,
  Loader2,
  Printer,
  RefreshCw,
  Send,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { useSessao } from "@/lib/empresa-context";
import { temRecurso } from "@/lib/assinatura";
import { formatarMoeda } from "@/lib/format";
import { FORMAS_PAGAMENTO } from "@/lib/fiscal/nfe/constantes";
import { SimpleSelect } from "@/components/simple-select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Modo = "sefaz" | "simulacao";

type Verificacao = {
  chave: string;
  numero: number;
  serie: number;
  cfop: string;
  usandoA1: boolean;
  totais: { produtos: number; desconto: number; nota: number };
};

export type NotaEmitida = {
  id: number;
  chave: string;
  numero: number;
  serie: number;
  status: "autorizada" | "rejeitada" | "denegada" | "pendente";
  c_stat: string | null;
  protocolo: string | null;
  x_motivo: string | null;
  valor_total: number;
  simulacao: boolean;
};

const formatarChave = (chave: string) => chave.replace(/(\d{4})(?=\d)/g, "$1 ");

async function chamar(url: string, corpo?: object) {
  const resposta = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  return { ok: resposta.ok, json: await resposta.json().catch(() => ({})) };
}

// ---------- Resultado ----------
function Resultado({ nota, onAtualizar, onFechar }: { nota: NotaEmitida; onAtualizar: (n: NotaEmitida) => void; onFechar: () => void }) {
  const [consultando, setConsultando] = useState(false);

  async function consultar() {
    setConsultando(true);
    const { ok, json } = await chamar(`/api/fiscal/nfe/${nota.id}/consultar`);
    setConsultando(false);
    if (!ok) {
      toast.error(json.error ?? "Falha ao consultar a SEFAZ.");
      return;
    }
    onAtualizar(json.nota);
  }

  const visual = {
    autorizada: { icone: CheckCircle2, cor: "border-success/30 bg-success/5", iconeCor: "text-success", titulo: "NF-e autorizada" },
    rejeitada: { icone: XCircle, cor: "border-destructive/30 bg-destructive/5", iconeCor: "text-destructive", titulo: "NF-e rejeitada pela SEFAZ" },
    denegada: { icone: XCircle, cor: "border-destructive/30 bg-destructive/5", iconeCor: "text-destructive", titulo: "Uso da NF-e denegado" },
    pendente: { icone: Clock, cor: "border-warning/40 bg-warning/10", iconeCor: "text-warning-foreground", titulo: "Aguardando a SEFAZ" },
  }[nota.status];
  const Icone = visual.icone;

  return (
    <div className="space-y-4">
      <div className={cn("flex items-start gap-3 rounded-2xl border p-4", visual.cor)}>
        <Icone className={cn("mt-0.5 size-5 shrink-0", visual.iconeCor)} />
        <div className="min-w-0 text-sm">
          <p className="font-medium">
            {nota.simulacao ? "NF-e gerada (simulação)" : visual.titulo} · nº {nota.numero} · série {nota.serie} ·{" "}
            {formatarMoeda(nota.valor_total)}
          </p>
          <p className="text-muted-foreground">
            {nota.c_stat && <span className="mr-1 font-medium tabular-nums">{nota.c_stat} -</span>}
            {nota.x_motivo}
          </p>
          {nota.status === "rejeitada" && (
            <p className="mt-2 text-xs text-muted-foreground">
              Corrija o que a SEFAZ apontou e fature de novo: o mesmo número será reaproveitado.
            </p>
          )}
        </div>
      </div>

      <dl className="space-y-2 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Chave de acesso</dt>
          <dd className="font-mono text-[13px] break-all">{formatarChave(nota.chave)}</dd>
        </div>
        {nota.protocolo && (
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{nota.simulacao ? "Protocolo (simulado)" : "Protocolo de autorização"}</dt>
            <dd className="font-mono tabular-nums">{nota.protocolo}</dd>
          </div>
        )}
      </dl>

      <DialogFooter>
        <Button variant="outline" onClick={onFechar}>
          Fechar
        </Button>
        {nota.status === "pendente" && (
          <Button onClick={consultar} disabled={consultando}>
            {consultando ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            Consultar situação
          </Button>
        )}
        {nota.status === "autorizada" && (
          <>
            <Button variant="outline" nativeButton={false} render={<a href={`/api/fiscal/nfe/${nota.id}/xml`} />}>
              <Download />
              Baixar XML
            </Button>
            <Button nativeButton={false} render={<a href={`/api/fiscal/nfe/${nota.id}/danfe`} target="_blank" rel="noopener" />}>
              <Printer />
              Abrir DANFE
            </Button>
          </>
        )}
      </DialogFooter>
    </div>
  );
}

// ---------- Diálogo ----------
export function FaturarNfeDialog({
  pedido,
  onFechar,
  onEmitida,
}: {
  pedido: { id: number; numero_pedido: number } | null;
  onFechar: () => void;
  onEmitida: () => void;
}) {
  const podeEnviarSefaz = temRecurso(useSessao().recursos, "nfe_sefaz");
  const [modo, setModo] = useState<Modo>(podeEnviarSefaz ? "sefaz" : "simulacao");
  const [forma, setForma] = useState("17");
  const [conferindo, setConferindo] = useState(false);
  const [pendencias, setPendencias] = useState<string[]>([]);
  const [verificacao, setVerificacao] = useState<Verificacao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [emitindo, setEmitindo] = useState(false);
  const [nota, setNota] = useState<NotaEmitida | null>(null);

  async function conferir(modoConferencia = modo) {
    if (!pedido) return;
    setConferindo(true);
    setErro(null);
    const { ok, json } = await chamar("/api/fiscal/nfe", {
      pedidoId: pedido.id,
      formaPagamento: forma,
      acao: "verificar",
      modo: modoConferencia,
    });
    setConferindo(false);
    setPendencias(json.pendencias ?? []);
    setVerificacao(ok ? json.verificacao : null);
    if (!ok && !json.pendencias) setErro(json.error ?? "Falha ao conferir os dados.");
  }

  useEffect(() => {
    if (!pedido) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reinicia ao abrir para outro pedido
    setNota(null);
    conferir();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir
  }, [pedido?.id]);

  function trocarModo(novo: Modo) {
    setModo(novo);
    conferir(novo);
  }

  async function emitir() {
    if (!pedido) return;
    setEmitindo(true);
    const { ok, json } = await chamar("/api/fiscal/nfe", { pedidoId: pedido.id, formaPagamento: forma, acao: "emitir", modo });
    setEmitindo(false);
    if (!ok) {
      if (json.pendencias) setPendencias(json.pendencias);
      toast.error(json.error ?? "Não foi possível emitir a NF-e.");
      return;
    }
    setNota(json.nota);
    const n: NotaEmitida = json.nota;
    if (n.status === "autorizada") toast.success(`NF-e nº ${n.numero} ${n.simulacao ? "gerada (simulação)" : "autorizada"}.`);
    else if (n.status === "pendente") toast.warning("A SEFAZ ainda não respondeu. Consulte a situação em instantes.");
    else toast.error(`SEFAZ: ${n.c_stat} - ${n.x_motivo}`);
    onEmitida();
  }

  const opcoesModo: { valor: Modo; titulo: string; descricao: string; icone: typeof Send }[] = [
    {
      valor: "sefaz",
      titulo: "Enviar à SEFAZ",
      descricao: podeEnviarSefaz ? "Homologação: envio real, sem valor fiscal" : "Disponível no plano Completo",
      icone: Send,
    },
    { valor: "simulacao", titulo: "Simular", descricao: "Não envia; protocolo simulado", icone: FlaskConical },
  ];

  return (
    <Dialog open={!!pedido} onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Faturar pedido #{pedido?.numero_pedido}</DialogTitle>
          <DialogDescription>Emissão de NF-e modelo 55.</DialogDescription>
        </DialogHeader>

        {nota ? (
          <Resultado
            nota={nota}
            onFechar={onFechar}
            onAtualizar={(n) => {
              setNota(n);
              onEmitida();
            }}
          />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Modo de emissão">
              {opcoesModo.map(({ valor, titulo, descricao, icone: Icone }) => (
                <button
                  key={valor}
                  type="button"
                  role="radio"
                  aria-checked={modo === valor}
                  disabled={valor === "sefaz" && !podeEnviarSefaz}
                  onClick={() => trocarModo(valor)}
                  className={cn(
                    "flex items-start gap-2 rounded-2xl border p-3 text-left text-sm transition-colors hover:bg-muted/50 disabled:cursor-not-allowed disabled:opacity-50",
                    modo === valor && "border-primary bg-primary/5 ring-1 ring-primary"
                  )}
                >
                  <Icone className={cn("mt-0.5 size-4 shrink-0", modo === valor ? "text-primary" : "text-muted-foreground")} />
                  <span>
                    <span className="block font-medium">{titulo}</span>
                    <span className="block text-xs text-muted-foreground">{descricao}</span>
                  </span>
                </button>
              ))}
            </div>

            {conferindo ? (
              <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Conferindo cadastros e validando o XML…
              </div>
            ) : pendencias.length > 0 ? (
              <div className="space-y-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <AlertTriangle className="size-4 text-destructive" /> Corrija antes de faturar
                </p>
                <ul className="list-disc space-y-1 pl-5 text-sm">
                  {pendencias.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
                <p className="text-xs text-muted-foreground">
                  Ajuste em Empresas, Clientes, Produtos ou Fiscal e clique em conferir novamente.
                </p>
              </div>
            ) : erro ? (
              <p className="rounded-2xl bg-destructive/10 p-3 text-sm text-destructive">{erro}</p>
            ) : verificacao ? (
              <div className="space-y-2 rounded-2xl border p-4 text-sm">
                <p className="flex items-center gap-2 font-medium">
                  <FileCheck2 className="size-4 text-success" /> Dados conferidos e XML válido no schema
                </p>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
                  <dt className="text-muted-foreground">Número / série</dt>
                  <dd className="text-right tabular-nums">
                    {verificacao.numero} / {verificacao.serie}
                  </dd>
                  <dt className="text-muted-foreground">CFOP</dt>
                  <dd className="text-right tabular-nums">{verificacao.cfop}</dd>
                  <dt className="text-muted-foreground">Produtos</dt>
                  <dd className="text-right tabular-nums">{formatarMoeda(verificacao.totais.produtos)}</dd>
                  <dt className="text-muted-foreground">Desconto</dt>
                  <dd className="text-right tabular-nums">− {formatarMoeda(verificacao.totais.desconto)}</dd>
                  <dt className="font-medium">Total da nota</dt>
                  <dd className="text-right font-semibold tabular-nums">{formatarMoeda(verificacao.totais.nota)}</dd>
                  <dt className="text-muted-foreground">Assinatura</dt>
                  <dd className="text-right">{verificacao.usandoA1 ? "Certificado A1" : "Certificado de teste"}</dd>
                </dl>
              </div>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="forma_pagamento">Forma de pagamento</Label>
              <SimpleSelect id="forma_pagamento" value={forma} onChange={setForma} opcoes={FORMAS_PAGAMENTO} />
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => conferir()} disabled={conferindo || emitindo}>
                <RefreshCw />
                Conferir novamente
              </Button>
              <Button onClick={emitir} disabled={!verificacao || pendencias.length > 0 || emitindo || conferindo}>
                {emitindo ? <Loader2 className="animate-spin" /> : modo === "sefaz" ? <Send /> : <FlaskConical />}
                {emitindo ? (modo === "sefaz" ? "Enviando à SEFAZ…" : "Gerando…") : modo === "sefaz" ? "Emitir na SEFAZ" : "Simular emissão"}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
