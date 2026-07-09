import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Outbound user profile shape.
 * Field names use snake_case to match the API Gateway's UserProfile interface
 * in `user-service.client.ts`: { id, email, first_name, last_name, phone, address, status }
 */
export class UserResponseDto {
  @ApiProperty({ description: 'User UUID', format: 'uuid' })
  id: string;

  @ApiProperty({ description: 'User email address' })
  email: string;

  @ApiProperty({ description: "User's first name" })
  first_name: string;

  @ApiProperty({ description: "User's last name" })
  last_name: string;

  @ApiPropertyOptional({ description: "User's phone number", nullable: true })
  phone: string | null;

  @ApiPropertyOptional({ description: "User's address", nullable: true })
  address: string | null;

  @ApiPropertyOptional({ description: "User's Date Of Birth", nullable: true })
  date_of_birth: Date | null;

  @ApiProperty({ description: 'Account status', example: 'active' })
  status: string;

  @ApiProperty({ description: 'Profile creation timestamp', format: 'date-time' })
  created_at: string;

  @ApiProperty({ description: 'Profile last update timestamp', format: 'date-time' })
  updated_at: string;
}
