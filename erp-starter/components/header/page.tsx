"use client";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
    DropdownMenuGroup,
    DropdownMenuRadioGroup,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuPortal,
    DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { List, Swords } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";

export default function Header() {
    const { setTheme } = useTheme();
    return (
        <header className="bg-gradient-to-br from-purple-950 via-slate-900 to-zinc-900 text-white shadow-md">
            <div className="flex justify-between p-4 items-center">
                <h1 className="text-xl font-bold flex items-center justify-center"><Swords />ERP</h1>
                <div>
                    <DropdownMenu>
                        <DropdownMenuTrigger>
                            <List />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuGroup>
                                <DropdownMenuLabel>Menu</DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem>
                                    <Link href="/pedidos" className="w-full cursor-pointer">
                                        Pedidos
                                    </Link>
                                </DropdownMenuItem>

                                <DropdownMenuItem>
                                    <Link href="/produtos" className="w-full cursor-pointer">
                                        Produtos
                                    </Link>
                                </DropdownMenuItem>

                                <DropdownMenuItem>
                                    <Link href="/clientes" className="w-full cursor-pointer">
                                        Clientes
                                    </Link>
                                </DropdownMenuItem>

                            </DropdownMenuGroup>
                            <DropdownMenuSeparator />
                            <DropdownMenuSub>
                                <DropdownMenuSubTrigger>Tema</DropdownMenuSubTrigger>
                                <DropdownMenuPortal>
                                    <DropdownMenuSubContent>
                                        <DropdownMenuItem onClick={() => setTheme("light")}>
                                            Claro
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={() => setTheme("dark")}>
                                            Escuro
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={() => setTheme("system")}>
                                            Sistema
                                        </DropdownMenuItem>
                                    </DropdownMenuSubContent>
                                </DropdownMenuPortal>
                            </DropdownMenuSub>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>
        </header>
    );
}