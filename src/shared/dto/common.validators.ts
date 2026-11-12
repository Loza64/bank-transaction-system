import { applyDecorators } from '../utils/apply-decorators';
import { Transform } from 'class-transformer';
import { IsStrongPassword, Matches, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const lowerTrim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;
const upperTrim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

export const Trim = (): PropertyDecorator => Transform(trim);
export const LowerTrim = (): PropertyDecorator => Transform(lowerTrim);
export const UpperTrim = (): PropertyDecorator => Transform(upperTrim);

export const IsPasswordPolicy = (): PropertyDecorator =>
  applyDecorators(
    IsStrongPassword(
      { minLength: 10, minLowercase: 1, minUppercase: 1, minNumbers: 1, minSymbols: 1 },
      { message: 'password debe tener al menos 10 caracteres e incluir mayúscula, minúscula, número y símbolo' },
    ),
    MaxLength(72),
  );

export const IsMoneyAmount = (): PropertyDecorator =>
  applyDecorators(
    Matches(/^(?=.*[1-9])\d{1,15}(\.\d{1,2})?$/, {
      message: '$property debe ser un monto positivo con hasta 2 decimales, enviado como string (ej. "150.25")',
    }),
  );

export const USERNAME_PATTERN = /^[a-z0-9._-]{3,50}$/;
