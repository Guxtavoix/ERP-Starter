"use client";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
    DropdownMenuGroup,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuPortal,
    DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { List, ShoppingCart, Swords, Package, User, Moon, Sun, SunMoon } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";

export default function Header() {
    const { setTheme } = useTheme();
    return (
        <header className="bg-black text-white shadow-md">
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
                                    <Link href="/pedidos" className="w-full cursor-pointer flex gap-2">
                                        <ShoppingCart/> Pedidos
                                    </Link>
                                </DropdownMenuItem>

                                <DropdownMenuItem>
                                    <Link href="/produtos" className="w-full cursor-pointer flex gap-2">
                                        <Package/>Produtos
                                    </Link>
                                </DropdownMenuItem>

                                <DropdownMenuItem>
                                    <Link href="/clientes" className="w-full cursor-pointer flex gap-2">
                                        <User/>Clientes
                                    </Link>
                                </DropdownMenuItem>

                            </DropdownMenuGroup>
                            <DropdownMenuSeparator />
                            <DropdownMenuSub>
                                <DropdownMenuSubTrigger><Moon/><Sun/>Tema</DropdownMenuSubTrigger>
                                <DropdownMenuPortal>
                                    <DropdownMenuSubContent>
                                        <DropdownMenuItem onClick={() => setTheme("light")}>
                                            <Sun/>Claro
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={() => setTheme("dark")}>
                                            <Moon/>Escuro
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={() => setTheme("system")}>
                                            <SunMoon/>Sistema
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