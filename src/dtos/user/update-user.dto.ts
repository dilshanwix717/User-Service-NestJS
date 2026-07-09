import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, MinLength, MaxLength, IsDateString } from 'class-validator';
import { Transform } from 'class-transformer';

export class UpdateUserDto {
  @ApiPropertyOptional({ description: "User's first name", minLength: 1, maxLength: 100 })
  @IsOptional()
  @IsString({ message: 'first_name must be a string' })
  @MinLength(1, { message: 'first_name must be at least 1 character' })
  @MaxLength(100, { message: 'first_name must not exceed 100 characters' })
  @Transform(({ value }) => (value as string)?.trim())
  first_name?: string;

  @ApiPropertyOptional({ description: "User's last name", minLength: 1, maxLength: 100 })
  @IsOptional()
  @IsString({ message: 'last_name must be a string' })
  @MinLength(1, { message: 'last_name must be at least 1 character' })
  @MaxLength(100, { message: 'last_name must not exceed 100 characters' })
  @Transform(({ value }) => (value as string)?.trim())
  last_name?: string;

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
}
