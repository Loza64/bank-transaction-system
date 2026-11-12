import { IsString, MaxLength, MinLength } from 'class-validator';
import { IsPasswordPolicy, LowerTrim } from '../../../shared/dto/common.validators';
import { UserSignupDto } from '../../user/application/user.dto';

export class LoginDto {
  @LowerTrim()
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  identifier!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password!: string;
}

export class RefreshTokenDto {
  @IsString()
  @MinLength(20)
  @MaxLength(200)
  refreshToken!: string;
}

export class RegisterDto extends UserSignupDto {}

export class ChangePasswordDto {
  @IsString()
  @MaxLength(72)
  currentPassword!: string;

  @IsString()
  @IsPasswordPolicy()
  newPassword!: string;
}
