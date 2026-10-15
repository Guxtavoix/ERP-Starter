import { cn } from "cn";
import { Label } from "@/components/ui/label";

// Bloco de formulário com título e grade de 6 colunas.
export function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4">
      <legend className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{titulo}</legend>
      <div className="grid gap-4 sm:grid-cols-6">{children}</div>
    </fieldset>
  );
}

// Rótulo + campo; por padrão ocupa metade da linha.
export function Campo({
  id,
  label,
  className,
  children,
}: {
  id: string;
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-2", className ?? "sm:col-span-3")}>
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}
