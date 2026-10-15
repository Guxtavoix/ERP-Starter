"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

interface InactivityHandlerProps {
  timeoutInMinutes?: number;
}

// Encerra a sessão após um período sem interação.
// Fechar o navegador já desloga, pois os cookies de sessão não têm validade (ver proxy.ts).
export function InactivityHandler({ timeoutInMinutes = 15 }: InactivityHandlerProps) {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout>;

    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        await supabase.auth.signOut();
        toast.info("Sessão encerrada por inatividade.");
        router.replace("/login");
        router.refresh();
      }, timeoutInMinutes * 60 * 1000);
    };

    const events = ["mousemove", "keydown", "click", "scroll", "touchstart"];
    events.forEach((event) => window.addEventListener(event, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      clearTimeout(timer);
      events.forEach((event) => window.removeEventListener(event, resetTimer));
    };
  }, [router, timeoutInMinutes]);

  return null;
}
