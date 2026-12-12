import { createContext, type Dispatch, type SetStateAction, useContext, useLayoutEffect } from 'react';

export const refreshMs = 15_000;
export const AgendaInteractions = createContext<Dispatch<SetStateAction<number>> | null>(null);

// El menú puede ceder el foco a un diálogo antes de terminar de cerrarse.
export function useAgendaInteraction(active: boolean) {
  const count = useContext(AgendaInteractions);
  useLayoutEffect(() => {
    if (!active || !count) return;
    count(n => n + 1);
    return () => count(n => n - 1);
  },[active,count]);
}
