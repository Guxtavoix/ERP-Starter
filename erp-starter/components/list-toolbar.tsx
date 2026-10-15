"use client";

import { Search } from "lucide-react";
import { cn } from "cn";
import { Input } from "@/components/ui/input";

// Barra acima das tabelas: busca + filtros em formato de "abas".
export function ListToolbar<T extends string>({
  busca,
  onBusca,
  placeholder,
  filtros,
  filtro,
  onFiltro,
  extra,
}: {
  extra?: React.ReactNode;
  busca: string;
  onBusca: (valor: string) => void;
  placeholder: string;
  filtros: { valor: T; label: string }[];
  filtro: T;
  onFiltro: (valor: T) => void;
}) {
  return (
    <div className="flex flex-col gap-3 border-b p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
      <div className="relative w-full sm:max-w-xs">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={busca}
          onChange={(e) => onBusca(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="pl-9"
        />
      </div>
      {extra}
      </div>
      <div className="flex gap-1 overflow-x-auto rounded-full bg-muted p-0.5" role="tablist">
        {filtros.map((f) => (
          <button
            key={f.valor}
            type="button"
            role="tab"
            aria-selected={filtro === f.valor}
            onClick={() => onFiltro(f.valor)}
            className={cn(
              "rounded-full px-3 py-1 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
              filtro === f.valor && "bg-background font-medium text-foreground shadow-xs"
            )}
          >
            {f.label}
          </button>
        ))}
      </div>
    </div>
  );
}
