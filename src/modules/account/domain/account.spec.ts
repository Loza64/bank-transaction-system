import { generateAccountNumber, isValidAccountNumber } from './account';

describe('account numbers', () => {
  it('generates 12-digit numbers with a valid Luhn check digit', () => {
    for (let i = 0; i < 200; i++) {
      const number = generateAccountNumber();
      expect(number).toMatch(/^[1-9]\d{11}$/);
      expect(isValidAccountNumber(number)).toBe(true);
    }
  });

  it('detects a single mistyped digit', () => {
    const number = generateAccountNumber();
    const typo = number.slice(0, 5) + ((Number(number[5]) + 1) % 10) + number.slice(6);
    expect(isValidAccountNumber(typo)).toBe(false);
  });
});
