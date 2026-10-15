import { notFound } from "next/navigation";
import { getSessao } from "@/lib/sessao-server";
import { podeGerenciarUsuarios } from "@/lib/papeis";
import { UsuariosLista } from "./usuarios-lista";

export const metadata = { title: "Usuários" };

export default async function UsuariosPage() {
  const { sessao } = await getSessao();
  if (!sessao || !podeGerenciarUsuarios(sessao.papel)) notFound();
  return <UsuariosLista />;
}
