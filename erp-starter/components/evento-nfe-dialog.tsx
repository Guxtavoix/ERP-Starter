"use client";

import { useEffect, useState } from "react";
import { Ban, CheckCircle2, FilePenLine, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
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

export type TipoEventoNfe = "cancelamento" | "cce";
export type NotaParaEvento = { id: number; numero: number; serie: number; simulacao: boolean };

type Evento = { id: number; status: string; c_stat: string | null; x_motivo: string | null; protocolo: string | null; sequencia: number };

const CONFIG = {
  cancelamento: {
    titulo: "Cancelar NF-e",
    rotulo: "Justificativa do cancelamento",
    placeholder: "Ex.: Pedido cancelado pelo cliente antes da saída da mercadoria.",
    min: 15,
    max: 255,
    botao: "Cancelar NF-e",
    icone: Ban,
    avisos: [
      "O cancelamento só é aceito em até 24 horas após a autorização e se a mercadoria ainda não circulou.",
      "Não pode ser desfeito. Se precisar faturar o pedido de novo, será emitida uma nova NF-e.",
    ],
  },
  cce: {
    titulo: "Carta de correção (CC-e)",
    rotulo: "Correção",
    placeholder: "Ex.: Onde se lê complemento 'Sala 3', leia-se 'Sala 4'.",
    min: 15,
    max: 1000,
    botao: "Registrar correção",
    icone: FilePenLine,
    avisos: [
      "Não corrige valores, impostos, quantidades, dados que mudem o remetente ou o destinatário, nem a data de emissão/saída.",
      "Cada nova carta substitui a anterior: escreva todas as correções desta nota, inclusive as já enviadas.",
    ],
  },
} as const;

export function EventoNfeDialog({
  nota,
  tipo,
  onFechar,
  onRegistrado,
}: {
  nota: NotaParaEvento | null;
  tipo: TipoEventoNfe;
  onFechar: () => void;
  onRegistrado: () => void;
}) {
  const c = CONFIG[tipo];
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<Evento | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reinicia a cada abertura
    setTexto("");
    setResultado(null);
  }, [nota?.id, tipo]);

  const tamanho = texto.trim().length;
  const valido = tamanho >= c.min && tamanho <= c.max;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!nota) return;
    setEnviando(true);
    const resposta = await fetch(`/api/fiscal/nfe/${nota.id}/evento`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo, texto }),
    });
    const json = await resposta.json().catch(() => ({}));
    setEnviando(false);
    if (!resposta.ok) {
      toast.error(json.error ?? "Não foi possível registrar o evento.");
      return;
    }
    setResultado(json.evento);
    if (json.evento.status === "registrado") toast.success(tipo === "cancelamento" ? "NF-e cancelada." : "Carta de correção registrada.");
    else toast.error(`SEFAZ: ${json.evento.c_stat ?? ""} ${json.evento.x_motivo ?? ""}`);
    onRegistrado();
  }

  const Icone = c.icone;

  return (
    <Dialog open={!!nota} onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{c.titulo}</DialogTitle>
          <DialogDescription>
            NF-e nº {nota?.numero} · série {nota?.serie}
            {nota?.simulacao && " · simulação (não é enviada à SEFAZ)"}
          </DialogDescription>
        </DialogHeader>

        {resultado ? (
          <div className="space-y-4">
            <div
              className={cn(
                "flex items-start gap-3 rounded-2xl border p-4 text-sm",
                resultado.status === "registrado" ? "border-success/30 bg-success/5" : "border-destructive/30 bg-destructive/5"
              )}
            >
              {resultado.status === "registrado" ? (
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
              ) : (
                <XCircle className="mt-0.5 size-5 shrink-0 text-destructive" />
              )}
              <div>
                <p className="font-medium">
                  {resultado.status === "registrado"
                    ? tipo === "cancelamento"
                      ? "Cancelamento registrado"
                      : `Carta de correção nº ${resultado.sequencia} registrada`
                    : resultado.status === "pendente"
                      ? "Sem resposta da SEFAZ"
                      : "Evento rejeitado pela SEFAZ"}
                </p>
                <p className="text-muted-foreground">
                  {resultado.c_stat && <span className="mr-1 font-medium tabular-nums">{resultado.c_stat} -</span>}
                  {resultado.x_motivo}
                </p>
                {resultado.protocolo && <p className="mt-1 font-mono text-xs">Protocolo {resultado.protocolo}</p>}
              </div>
            </div>
            <DialogFooter>
              <Button onClick={onFechar}>Fechar</Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={enviar} className="space-y-4">
            <ul className="space-y-1.5 rounded-2xl bg-muted/60 p-3 text-xs text-muted-foreground">
              {c.avisos.map((a) => (
                <li key={a}>• {a}</li>
              ))}
            </ul>
            <div className="space-y-2">
              <Label htmlFor="texto_evento">{c.rotulo}</Label>
              <Textarea
                id="texto_evento"
                rows={tipo === "cce" ? 5 : 3}
                maxLength={c.max}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder={c.placeholder}
                autoFocus
              />
              <p className={cn("text-right text-xs tabular-nums", valido || tamanho === 0 ? "text-muted-foreground" : "text-destructive")}>
                {tamanho}/{c.max} {tamanho < c.min && `(mínimo ${c.min})`}
              </p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onFechar}>
                Voltar
              </Button>
              <Button type="submit" variant={tipo === "cancelamento" ? "destructive" : "default"} disabled={!valido || enviando}>
                {enviando ? <Loader2 className="animate-spin" /> : <Icone />}
                {c.botao}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
