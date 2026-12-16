import { createContext, useContext } from "react";

export const TransactionDialogContext = createContext<
  ((id: string) => void) | null
>(null);

export function useOpenTransaction() {
  const open = useContext(TransactionDialogContext);
  if (!open) throw new Error("Transaction actions require the dialog provider");
  return open;
}
