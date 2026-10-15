import { FileCode2, Printer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

// Situação da nota fiscal (simulação, autorizada, rejeitada, pendente, denegada)
export function NotaStatusBadge({ status, simulacao }: { status: string; simulacao: boolean }) {
  if (simulacao) return <Badge variant="warning">Simulação</Badge>;
  if (status === "autorizada") return <Badge variant="success">Autorizada</Badge>;
  if (status === "pendente") return <Badge variant="warning">Pendente</Badge>;
  if (status === "denegada") return <Badge variant="destructive">Denegada</Badge>;
  return <Badge variant="destructive">Rejeitada</Badge>;
}

// Atalhos de uma nota fiscal: DANFE (PDF, só para nota autorizada) e XML (download).
export function NotaAcoes({ id, autorizada }: { id: number; autorizada: boolean }) {
  return (
    <div className="flex shrink-0 items-center">
      {autorizada && (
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
    </div>
  );
}
