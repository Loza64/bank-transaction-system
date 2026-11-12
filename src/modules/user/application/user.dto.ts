import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  IsPasswordPolicy,
  LowerTrim,
  Trim,
  USERNAME_PATTERN,
} from '../../../shared/dto/common.validators';

const USERNAME_MESSAGE = 'username debe tener 3-50 caracteres: minúsculas, números, punto, guion o guion bajo';

export class UserSignupDto {
  @LowerTrim()
  @IsString()
  @Matches(USERNAME_PATTERN, { message: USERNAME_MESSAGE })
  username!: string;

  @Trim()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @Trim()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  surname!: string;

  @LowerTrim()
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @IsPasswordPolicy()
  password!: string;
}

export class CreateUserDto extends UserSignupDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  roleId?: number;
}

export class UpdateUserDto {
  @IsOptional()
  @LowerTrim()
  @IsString()
  @Matches(USERNAME_PATTERN, { message: USERNAME_MESSAGE })
  username?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  surname?: string;

  @IsOptional()
  @LowerTrim()
  @IsEmail()
  @MaxLength(255)
  email?: string;
}

export class AssignRoleDto {
  @ValidateIf((dto: AssignRoleDto) => dto.roleId !== null)
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  roleId!: number | null;
}

export class UpdateUserStatusDto {
  @IsBoolean()
  blocked!: boolean;
}
