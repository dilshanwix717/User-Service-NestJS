import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsEmail,
  IsUUID,
  IsOptional,
  MinLength,
  MaxLength,
  IsDateString,
} from 'class-validator';
import { Transform } from 'class-transformer';

export class CreateUserDto {
  @ApiProperty({ description: 'User UUID — from Auth Service credential ID', format: 'uuid' })
  @IsUUID('4', { message: 'user_id must be a valid UUID v4' })
  user_id: string;

  @ApiProperty({ description: 'User email address', example: 'user@example.com' })
  @IsEmail({}, { message: 'email must be a valid email address' })
  @Transform(({ value }) => (value as string)?.trim().toLowerCase())
  email: string;

  @ApiProperty({ description: "User's first name", minLength: 1, maxLength: 100 })
  @IsString({ message: 'first_name must be a string' })
  @MinLength(1, { message: 'first_name must be at least 1 character' })
  @MaxLength(100, { message: 'first_name must not exceed 100 characters' })
  @Transform(({ value }) => (value as string)?.trim())
  first_name: string;

  @ApiProperty({ description: "User's last name", minLength: 1, maxLength: 100 })
  @IsString({ message: 'last_name must be a string' })
  @MinLength(1, { message: 'last_name must be at least 1 character' })
  @MaxLength(100, { message: 'last_name must not exceed 100 characters' })
  @Transform(({ value }) => (value as string)?.trim())
  last_name: string;

  @ApiPropertyOptional({ description: "User's phone number", maxLength: 20 })
  @IsOptional()
  @IsString({ message: 'phone must be a string' })
  @MaxLength(20, { message: 'phone must not exceed 20 characters' })
  phone?: string;

  @ApiPropertyOptional({ description: "User's address", maxLength: 500 })
  @IsOptional()
  @IsString({ message: 'address must be a string' })
  @MaxLength(500, { message: 'address must not exceed 500 characters' })
  address?: string;

  @ApiPropertyOptional({ description: "User's Date Of Birth" })
  @IsOptional()
  @IsDateString()
  date_of_birth?: string;

  @ApiPropertyOptional({
    description: 'Account status (lowercase)',
    default: 'active',
    example: 'active',
  })
  @IsOptional()
  @IsString({ message: 'status must be a string' })
  status?: string;
}
