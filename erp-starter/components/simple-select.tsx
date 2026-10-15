"use client";

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// Select simples a partir de um mapa { valor: rótulo }; mostra o rótulo (não o valor) no campo.
export function SimpleSelect({
  id,
  value,
  onChange,
  opcoes,
  placeholder,
}: {
  id?: string;
  value: string;
  onChange: (valor: string) => void;
  opcoes: Record<string, string>;
  placeholder?: string;
}) {
  return (
    <Select items={opcoes} value={value || null} onValueChange={(v) => onChange((v as string) ?? "")}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {Object.entries(opcoes).map(([valor, rotulo]) => (
            <SelectItem key={valor} value={valor}>
              {rotulo}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
