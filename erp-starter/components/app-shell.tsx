"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { cn } from "cn";
import {
  BadgeDollarSign,
  Boxes,
  Building2,
  Columns3,
  LayoutDashboard,
  Menu,
  Monitor,
  Moon,
  Package,
  Receipt,
  ShoppingCart,
  Sun,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SairButton } from "@/components/sair-button";
import { SimpleSelect } from "@/components/simple-select";
import { useSessao } from "@/lib/empresa-context";
import { PAPEIS, podeGerenciarEmpresas, podeGerenciarUsuarios, type Papel } from "@/lib/papeis";
import { selecionarEmpresa } from "@/app/(app)/actions";
import { MARCA } from "@/lib/marca";

type ItemNav = { href: string; label: string; icon: typeof LayoutDashboard };

const NAV: ItemNav[] = [
  { href: "/pedidos", label: "Pedidos", icon: ShoppingCart },
  { href: "/produtos", label: "Produtos", icon: Package },
  { href: "/clientes", label: "Clientes", icon: Users },
];

// O usuário comum já tem o kanban como tela inicial; os admins o acessam pelo menu.
function navPrincipal(papel: Papel): ItemNav[] {
  return [
    { href: "/", label: "Início", icon: LayoutDashboard },
    ...(papel !== "usuario_comum" ? [{ href: "/kanban", label: "Kanban", icon: Columns3 }] : []),
    ...NAV,
  ];
}

function navAdmin(papel: Papel): ItemNav[] {
  return [
    ...(podeGerenciarEmpresas(papel) ? [{ href: "/empresas", label: "Empresas", icon: Building2 }] : []),
    ...(podeGerenciarEmpresas(papel) ? [{ href: "/assinaturas", label: "Assinaturas", icon: BadgeDollarSign }] : []),
    ...(podeGerenciarUsuarios(papel) ? [{ href: "/usuarios", label: "Usuários", icon: UserCog }] : []),
    ...(podeGerenciarUsuarios(papel) ? [{ href: "/fiscal", label: "Fiscal · NF-e", icon: Receipt }] : []),
  ];
}

// Admin master: escolhe em qual empresa está trabalhando.
function SeletorEmpresa() {
  const { empresas, empresaId } = useSessao();
  const router = useRouter();
  const [trocando, startTransition] = useTransition();

  if (empresas.length === 0) return null;

  return (
    <div className={cn("space-y-1.5 px-1", trocando && "opacity-60")}>
      <p className="px-1 text-xs font-medium text-muted-foreground">Empresa ativa</p>
      <SimpleSelect
        value={empresaId ?? ""}
        opcoes={Object.fromEntries(empresas.map((e) => [e.id, e.nome]))}
        onChange={(id) =>
          startTransition(async () => {
            await selecionarEmpresa(id);
            router.refresh();
          })
        }
      />
    </div>
  );
}

function LinkNav({ item, pathname, onNavegar }: { item: ItemNav; pathname: string; onNavegar?: () => void }) {
  const { href, label, icon: Icon } = item;
  const ativo = href === "/" ? pathname === "/" : pathname.startsWith(href);
  return (
    <Link
      href={href}
      onClick={onNavegar}
      aria-current={ativo ? "page" : undefined}
      className={cn(
        "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
        ativo && "bg-sidebar-accent text-sidebar-accent-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
      )}
    >
      <Icon className="size-4" />
      {label}
    </Link>
  );
}

function Marca() {
  return (
    <Link href="/" className="flex items-center gap-2.5 px-2">
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Boxes className="size-4.5" />
      </span>
      <span className="text-[15px] font-semibold tracking-tight">{MARCA}</span>
    </Link>
  );
}

function SeletorTema() {
  const { theme, setTheme } = useTheme();
  const [montado, setMontado] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- o tema só é conhecido no navegador
  useEffect(() => setMontado(true), []);

  const opcoes = [
    { valor: "light", label: "Claro", icon: Sun },
    { valor: "dark", label: "Escuro", icon: Moon },
    { valor: "system", label: "Sistema", icon: Monitor },
  ];

  return (
    <div className="flex rounded-full bg-muted p-0.5" role="radiogroup" aria-label="Tema">
      {opcoes.map(({ valor, label, icon: Icon }) => {
        const ativo = montado && theme === valor;
        return (
          <button
            key={valor}
            type="button"
            role="radio"
            aria-checked={ativo}
            title={label}
            onClick={() => setTheme(valor)}
            className={cn(
              "flex flex-1 items-center justify-center rounded-full py-1.5 text-muted-foreground transition-colors hover:text-foreground",
              ativo && "bg-background text-foreground shadow-xs"
            )}
          >
            <Icon className="size-3.5" />
            <span className="sr-only">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

function ConteudoSidebar({ onNavegar }: { onNavegar?: () => void }) {
  const pathname = usePathname();
  const sessao = useSessao();
  const iniciais = sessao.usuarioNome
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte[0]?.toUpperCase())
    .join("");

  const admin = navAdmin(sessao.papel);

  return (
    <div className="flex h-full flex-col gap-6 overflow-y-auto p-4">
      <Marca />

      {sessao.papel === "admin_erp" && <SeletorEmpresa />}

      <nav className="flex flex-col gap-0.5">
        <p className="px-2 pb-1 text-xs font-medium text-muted-foreground">Menu</p>
        {navPrincipal(sessao.papel).map((item) => (
          <LinkNav key={item.href} item={item} pathname={pathname} onNavegar={onNavegar} />
        ))}
      </nav>

      {admin.length > 0 && (
        <nav className="flex flex-col gap-0.5">
          <p className="px-2 pb-1 text-xs font-medium text-muted-foreground">Administração</p>
          {admin.map((item) => (
            <LinkNav key={item.href} item={item} pathname={pathname} onNavegar={onNavegar} />
          ))}
        </nav>
      )}

      <div className="mt-auto flex flex-col gap-3">
        <SeletorTema />
        <div className="flex items-center gap-2.5 rounded-xl border p-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
            {iniciais || "?"}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{sessao.usuarioNome}</p>
            <p className="truncate text-xs text-muted-foreground">
              {sessao.papel === "admin_erp" ? PAPEIS.admin_erp : `${PAPEIS[sessao.papel]} · ${sessao.empresaNome}`}
            </p>
          </div>
        </div>
        <SairButton className="justify-start text-muted-foreground" />
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [menuAberto, setMenuAberto] = useState(false);

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Sidebar fixa (desktop) */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r bg-sidebar lg:block">
        <ConteudoSidebar />
      </aside>

      {/* Barra superior + gaveta (mobile/tablet) */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background/85 px-4 backdrop-blur lg:hidden">
        <Marca />
        <Button variant="ghost" size="icon" aria-label="Abrir menu" onClick={() => setMenuAberto(true)}>
          <Menu />
        </Button>
      </header>

      {menuAberto && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMenuAberto(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 border-r bg-sidebar shadow-xl animate-in slide-in-from-left duration-200">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Fechar menu"
              className="absolute top-4 right-3"
              onClick={() => setMenuAberto(false)}
            >
              <X />
            </Button>
            <ConteudoSidebar onNavegar={() => setMenuAberto(false)} />
          </aside>
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
    </div>
  );
}
