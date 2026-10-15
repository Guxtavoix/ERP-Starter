import { notFound } from "next/navigation";
import { getSessao } from "@/lib/sessao-server";
import { podeGerenciarEmpresas } from "@/lib/papeis";
import { EmpresasLista } from "./empresas-lista";

export const metadata = { title: "Empresas" };

export default async function EmpresasPage() {
  const { sessao } = await getSessao();
  if (!sessao || !podeGerenciarEmpresas(sessao.papel)) notFound();
  return <EmpresasLista />;
}
