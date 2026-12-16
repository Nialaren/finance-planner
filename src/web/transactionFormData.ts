export function transactionFormData(form: HTMLFormElement) {
  const values = new FormData(form);
  const frequency = values.get("frequency") || null;
  return {
    name: values.get("name"),
    direction: values.get("direction"),
    amount: values.get("amount"),
    currency: String(values.get("currency")).toUpperCase(),
    date: values.get("date"),
    frequency,
    endDate: frequency ? values.get("endDate") || null : null,
  };
}
