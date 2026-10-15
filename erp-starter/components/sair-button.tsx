"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

export function SairButton({ className }: { className?: string }) {
  const router = useRouter();

  async function sair() {
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <Button variant="ghost" size="sm" className={className} onClick={sair}>
      <LogOut />
      Sair
    </Button>
  );
}
