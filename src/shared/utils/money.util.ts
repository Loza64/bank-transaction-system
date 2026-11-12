export const normalizeAmount = (amount: string): string => {
  const [integerPart = '0', fractionPart = ''] = amount.split('.');
  return `${BigInt(integerPart).toString()}.${fractionPart.padEnd(2, '0').slice(0, 2)}`;
};
