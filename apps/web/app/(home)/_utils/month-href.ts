/** Endereço da home em um mês `AAAA-MM`. */
export const getMonthHref = (referenceMonth: string) => {
  const [year, month] = referenceMonth.split("-");
  return `/?year=${year}&month=${month}`;
};
