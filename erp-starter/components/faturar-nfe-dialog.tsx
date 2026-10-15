"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FileCheck2, FlaskConical, Loader2, Printer, RefreshCw } from "lucide-react";
import { toast } from "sonner";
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

type Verificacao = {
  chave: string;
  numero: number;
  serie: number;
  cfop: string;
  usandoA1: boolean;
  totais: { produtos: number; desconto: number; nota: number };
};

type NotaEmitida = {
  id: number;
  chave: string;
  numero: number;
  serie: number;
  protocolo: string;
  x_motivo: string;
  valor_total: number;
  usandoA1: boolean;
};

const formatarChave = (chave: string) => chave.replace(/(\d{4})(?=\d)/g, "$1 ");

async function chamar(corpo: object) {
  const resposta = await fetch("/api/fiscal/nfe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
  return { ok: resposta.ok, json: await resposta.json().catch(() => ({})) };
}

export function FaturarNfeDialog({
  pedido,
  onFechar,
  onEmitida,
}: {
  pedido: { id: number; numero_pedido: number } | null;
  onFechar: () => void;
  onEmitida: () => void;
}) {
  const [forma, setForma] = useState("17");
  const [conferindo, setConferindo] = useState(false);
  const [pendencias, setPendencias] = useState<string[]>([]);
  const [verificacao, setVerificacao] = useState<Verificacao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [emitindo, setEmitindo] = useState(false);
  const [nota, setNota] = useState<NotaEmitida | null>(null);

  async function conferir() {
    if (!pedido) return;
    setConferindo(true);
    setErro(null);
    const { ok, json } = await chamar({ pedidoId: pedido.id, formaPagamento: forma, acao: "verificar" });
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

  async function emitir() {
    if (!pedido) return;
    setEmitindo(true);
    const { ok, json } = await chamar({ pedidoId: pedido.id, formaPagamento: forma, acao: "emitir" });
    setEmitindo(false);
    if (!ok) {
      if (json.pendencias) setPendencias(json.pendencias);
      toast.error(json.error ?? "Não foi possível emitir a NF-e.");
      return;
    }
    setNota(json.nota);
    toast.success(`NF-e nº ${json.nota.numero} gerada (simulação).`);
    onEmitida();
  }

  return (
    <Dialog open={!!pedido} onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Faturar pedido #{pedido?.numero_pedido}</DialogTitle>
          <DialogDescription>Emissão de NF-e modelo 55.</DialogDescription>
        </DialogHeader>

        <div className="flex gap-3 rounded-2xl bg-warning/12 p-3 text-sm">
          <FlaskConical className="mt-0.5 size-4 shrink-0 text-warning-foreground" />
          <p>
            <strong>Modo simulação.</strong> A nota é montada, assinada e validada no schema oficial, mas{" "}
            <strong>não é enviada à SEFAZ</strong> e não tem valor fiscal. O envio real entra quando o certificado A1 estiver
            cadastrado e testado.
          </p>
        </div>

        {nota ? (
          // ---------- Resultado ----------
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-success/30 bg-success/5 p-4">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
              <div className="min-w-0 text-sm">
                <p className="font-medium">
                  NF-e nº {nota.numero} · série {nota.serie} · {formatarMoeda(nota.valor_total)}
                </p>
                <p className="text-muted-foreground">{nota.x_motivo}</p>
              </div>
            </div>
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Chave de acesso</dt>
                <dd className="font-mono text-[13px] break-all">{formatarChave(nota.chave)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Protocolo (simulado)</dt>
                <dd className="font-mono tabular-nums">{nota.protocolo}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Assinatura</dt>
                <dd>{nota.usandoA1 ? "Certificado A1 da empresa" : "Certificado de teste"}</dd>
              </div>
            </dl>
            <DialogFooter>
              <Button variant="outline" onClick={onFechar}>
                Fechar
              </Button>
              <Button variant="outline" nativeButton={false} render={<a href={`/api/fiscal/nfe/${nota.id}/xml`} />}>
                <Download />
                Baixar XML
              </Button>
              <Button nativeButton={false} render={<a href={`/api/fiscal/nfe/${nota.id}/danfe`} target="_blank" rel="noopener" />}>
                <Printer />
                Abrir DANFE
              </Button>
            </DialogFooter>
          </div>
        ) : (
          // ---------- Conferência + emissão ----------
          <div className="space-y-4">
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
                  Ajuste em Empresas, Clientes ou Produtos e clique em conferir novamente.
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
              <Button variant="outline" onClick={conferir} disabled={conferindo || emitindo}>
                <RefreshCw />
                Conferir novamente
              </Button>
              <Button onClick={emitir} disabled={!verificacao || pendencias.length > 0 || emitindo || conferindo}>
                {emitindo ? <Loader2 className="animate-spin" /> : <FileCheck2 />}
                Emitir NF-e (simulação)
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
