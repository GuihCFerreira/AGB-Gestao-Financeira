"use client";

import type { PiggyBank } from "@agb-finance/shared";
import { createContext, type ReactNode, useContext } from "react";

const PiggyBanksContext = createContext<PiggyBank[] | null>(null);

interface PiggyBanksProviderProps {
  piggyBanks: PiggyBank[];
  children: ReactNode;
}

/** Leva os cofrinhos da pessoa às telas e ao formulário de transação. */
export const PiggyBanksProvider = ({
  piggyBanks,
  children,
}: PiggyBanksProviderProps) => (
  <PiggyBanksContext.Provider value={piggyBanks}>
    {children}
  </PiggyBanksContext.Provider>
);

export const usePiggyBanks = () => {
  const piggyBanks = useContext(PiggyBanksContext);
  if (!piggyBanks) throw new Error("Falta o PiggyBanksProvider na página.");
  return piggyBanks;
};
