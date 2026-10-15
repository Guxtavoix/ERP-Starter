"use client";

import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type AcaoLinha = {
  label: string;
  icone: React.ReactNode;
  onClick: () => void;
  destrutiva?: boolean;
};

// Menu "..." no fim de cada linha da tabela.
export function RowActions({ acoes }: { acoes: AcaoLinha[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon-sm" aria-label="Ações" onClick={(e) => e.stopPropagation()}>
            <MoreHorizontal />
          </Button>
        }
      />
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        {acoes.map((acao) => (
          <DropdownMenuItem
            key={acao.label}
            onClick={acao.onClick}
            variant={acao.destrutiva ? "destructive" : "default"}
          >
            {acao.icone}
            {acao.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
