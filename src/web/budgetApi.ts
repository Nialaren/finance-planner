import type { BudgetSnapshot } from "../application/budget";

type BudgetAction = (
  url: string,
  method: string,
  data?: unknown,
) => Promise<boolean>;

export type BudgetViewProps = {
  data: BudgetSnapshot;
  action: BudgetAction;
  pending: boolean;
};

export async function request<T>(
  url: string,
  method = "GET",
  data?: unknown,
): Promise<T> {
  const response = await fetch(url, {
    method,
    headers:
      data === undefined ? undefined : { "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Request failed");
  return result as T;
}
