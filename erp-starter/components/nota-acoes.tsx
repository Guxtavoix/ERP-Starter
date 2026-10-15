import { FileCode2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

// Atalhos de uma nota fiscal: DANFE (PDF, abre em nova aba para imprimir) e XML (download).
export function NotaAcoes({ id }: { id: number }) {
  return (
    <div className="flex shrink-0 items-center">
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
