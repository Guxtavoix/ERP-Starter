"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client"; // Ajuste o caminho do seu client.ts
import { useRouter } from "next/navigation";

interface InactivityHandlerProps {
  timeoutInMinutes?: number;
}

export function InactivityHandler({ timeoutInMinutes = 15 }: InactivityHandlerProps) {
  const supabase = createClient();
  const router = useRouter();

  useEffect(() => {
    let timer: NodeJS.Timeout;

    const resetTimer = () => {
      clearTimeout(timer);
      
      // Define o tempo para deslogar (minutos * 60s * 1000ms)
      timer = setTimeout(async () => {
        await supabase.auth.signOut();
        router.push("/login");
        router.refresh();
      }, timeoutInMinutes * 60 * 1000);
    };

    // Eventos do usuário para detectar atividade
    const events = ["mousemove", "keydown", "click", "scroll", "touchstart"];

    events.forEach((event) => {
      window.addEventListener(event, resetTimer);
    });

    // Inicia o timer na montagem do componente
    resetTimer();

    return () => {
      clearTimeout(timer);
      events.forEach((event) => {
        window.removeEventListener(event, resetTimer);
      });
    };
  }, [supabase, router, timeoutInMinutes]);

  return null; // Componente apenas lógico, não renderiza HTML
}