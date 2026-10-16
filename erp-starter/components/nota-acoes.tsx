"use client";

import { Ban, FileCode2, FilePenLine, Printer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RowActions } from "@/components/row-actions";
import type { TipoEventoNfe } from "@/components/evento-nfe-dialog";

// Situação da nota fiscal (simulação, autorizada, cancelada, rejeitada, pendente, denegada)
export function NotaStatusBadge({ status, simulacao }: { status: string; simulacao: boolean }) {
  const situacao =
    status === "cancelada" ? (
      <Badge variant="neutral">Cancelada</Badge>
    ) : status === "autorizada" ? (
      <Badge variant="success">Autorizada</Badge>
    ) : status === "pendente" ? (
      <Badge variant="warning">Pendente</Badge>
    ) : status === "denegada" ? (
      <Badge variant="destructive">Denegada</Badge>
    ) : (
      <Badge variant="destructive">Rejeitada</Badge>
    );
  if (!simulacao) return situacao;
  return (
    <span className="inline-flex gap-1">
      <Badge variant="warning">Simulação</Badge>
      {status === "cancelada" && situacao}
    </span>
  );
}

// Atalhos de uma nota: DANFE (autorizada/cancelada), XML e menu de eventos (autorizada).
export function NotaAcoes({
  id,
  status,
  onEvento,
}: {
  id: number;
  status: string;
  onEvento?: (tipo: TipoEventoNfe) => void;
}) {
  const temDanfe = status === "autorizada" || status === "cancelada";
  return (
    <div className="flex shrink-0 items-center">
      {temDanfe && (
        <Button
          variant="ghost"
          size="icon-sm"
          title="DANFE (PDF)"
          aria-label="Abrir DANFE em PDF"
          nativeButton={false}
          render={<a href={`/api/fiscal/nfe/${id}/danfe`} target="_blank" rel="noopener" />}
        >
          <Printer />
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon-sm"
        title="XML"
        aria-label="Baixar XML"
        nativeButton={false}
        render={<a href={`/api/fiscal/nfe/${id}/xml`} />}
      >
        <FileCode2 />
      </Button>
      {onEvento && status === "autorizada" && (
        <RowActions
          acoes={[
            { label: "Carta de correção", icone: <FilePenLine />, onClick: () => onEvento("cce") },
            { label: "Cancelar NF-e", icone: <Ban />, onClick: () => onEvento("cancelamento"), destrutiva: true },
          ]}
        />
      )}
    </div>
  );
}

// Lista compacta dos eventos de uma nota, com download do XML de cada um
export function NotaEventos({
  eventos,
}: {
  eventos: { id: number; tipo: string; sequencia: number; status: string; simulacao: boolean }[];
}) {
  const registrados = eventos.filter((e) => e.status === "registrado");
  if (!registrados.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5 pt-1">
      {registrados.map((e) => (
        <a
          key={e.id}
          href={`/api/fiscal/documento/evento/${e.id}`}
          className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground hover:text-foreground"
          title="Baixar XML do evento"
        >
          {e.tipo === "cce" ? <FilePenLine className="size-3" /> : <Ban className="size-3" />}
          {e.tipo === "cce" ? `CC-e ${e.sequencia}` : "Cancelamento"}
          <FileCode2 className="size-3" />
        </a>
      ))}
    </div>
  );
}
