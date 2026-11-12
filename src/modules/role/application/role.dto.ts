import { ArrayUnique, IsArray, IsBoolean, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { UpperTrim } from '../../../shared/dto/common.validators';

const ROLE_NAME_PATTERN = /^[A-Z][A-Z0-9_]{1,49}$/;
const ROLE_NAME_MESSAGE = 'name debe estar en MAYÚSCULAS_CON_GUIONES_BAJOS (2-50 caracteres)';

export class CreateRoleDto {
  @UpperTrim()
  @IsString()
  @Matches(ROLE_NAME_PATTERN, { message: ROLE_NAME_MESSAGE })
  name!: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  permissions!: string[];
}

export class UpdateRoleDto {
  @IsOptional()
  @UpperTrim()
  @IsString()
  @Matches(ROLE_NAME_PATTERN, { message: ROLE_NAME_MESSAGE })
  name?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class SetRolePermissionsDto {
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  permissions!: string[];
}
