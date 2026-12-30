export const toCents = (amount: number) => Math.round(amount * 100);

/** Soma em reais, sem os erros de arredondamento do ponto flutuante. */
export const sumMoney = (amounts: number[]) =>
  amounts.reduce((sum, amount) => sum + toCents(amount), 0) / 100;

/**
 * Reparte o total entre os valores, na proporção de cada um. A soma do
 * resultado é sempre o total exato.
 */
export const distributeAmount = (total: number, amounts: number[]) => {
  const totalCents = toCents(total);
  const baseCents = toCents(sumMoney(amounts));
  let base = 0;
  let distributed = 0;
  return amounts.map((amount) => {
    base += toCents(amount);
    // Arredonda o acumulado, para a sobra de centavos não se perder.
    const target =
      baseCents > 0 ? Math.round((totalCents * base) / baseCents) : 0;
    const share = target - distributed;
    distributed = target;
    return share / 100;
  });
};
