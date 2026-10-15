import { TableCell, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";

export function LinhasCarregando({ colunas, linhas = 5 }: { colunas: number; linhas?: number }) {
  return Array.from({ length: linhas }).map((_, i) => (
    <TableRow key={i} className="hover:bg-transparent">
      {Array.from({ length: colunas }).map((_, j) => (
        <TableCell key={j}>
          <Skeleton className="h-4 w-full max-w-32" />
        </TableCell>
      ))}
    </TableRow>
  ));
}

export function LinhaVazia({
  colunas,
  icone,
  titulo,
  descricao,
}: {
  colunas: number;
  icone: React.ReactNode;
  titulo: string;
  descricao?: string;
}) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={colunas} className="py-14">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-5">
            {icone}
          </span>
          <p className="font-medium">{titulo}</p>
          {descricao && <p className="text-sm text-muted-foreground">{descricao}</p>}
        </div>
      </TableCell>
    </TableRow>
  );
}
