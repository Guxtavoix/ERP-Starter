"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";

interface InactivityHandlerProps {
  timeoutInMinutes?: number;
}

export function InactivityHandler({ timeoutInMinutes = 15 }: InactivityHandlerProps) {
  const supabase = createClient();
  const router = useRouter();

  useEffect(() => {
    let timer: NodeJS.Timeout;

    // 1. Lógica de Inatividade por tempo
    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        await supabase.auth.signOut();
        router.push("/login");
        router.refresh();
      }, timeoutInMinutes * 60 * 1000);
    };

    const events = ["mousemove", "keydown", "click", "scroll", "touchstart"];
    events.forEach((event) => window.addEventListener(event, resetTimer));
    resetTimer();

    // 2. BURLAR O CHROME: Limpa a sessão ao fechar a aba/janela
    const handleUnload = () => {
      // Dispara a limpeza imediata usando a API beacon/fetch do navegador
      // sem esperar a promessa assíncrona resolver (já que a janela vai fechar)
      navigator.sendBeacon("/api/auth/clear-session");
    };

    window.addEventListener("pagehide", handleUnload);

    return () => {
      clearTimeout(timer);
      events.forEach((event) => window.removeEventListener(event, resetTimer));
      window.removeEventListener("pagehide", handleUnload);
    };
  }, [supabase, router, timeoutInMinutes]);

  return null;
}