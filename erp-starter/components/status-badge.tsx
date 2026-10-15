import { Badge } from "@/components/ui/badge";

export function AtivoBadge({ ativo }: { ativo: boolean | null }) {
  return ativo === false ? (
    <Badge variant="neutral">Inativo</Badge>
  ) : (
    <Badge variant="success">Ativo</Badge>
  );
}

const VARIANTE_PEDIDO: Record<string, "default" | "warning" | "success" | "destructive" | "neutral"> = {
  Emitido: "default",
  "Em andamento": "warning",
  Finalizado: "success",
  Cancelado: "destructive",
};

export function PedidoStatusBadge({ status }: { status: string }) {
  return <Badge variant={VARIANTE_PEDIDO[status] ?? "neutral"}>{status}</Badge>;
}
