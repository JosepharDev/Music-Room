import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MinLength,
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

@ValidatorConstraint({ name: 'passwordMatch', async: false })
export class PasswordMatchConstraint
  implements ValidatorConstraintInterface
{
  validate(
    confirmPassword: string,
    args: ValidationArguments,
  ) {
    return confirmPassword === (args.object as RegisterDto).password;
  }

  defaultMessage() {
    return 'Passwords do not match';
  }
}

export class RegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  password: string;

  @IsString()
  @IsNotEmpty()
  @Validate(PasswordMatchConstraint)
  confirmPassword: string;

  @IsString()
  @IsNotEmpty()
  username: string;
}