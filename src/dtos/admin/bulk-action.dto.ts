import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  ArrayMinSize,
  IsUUID,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

const BULK_ACTIONS = ['suspend', 'delete'] as const;

export class BulkActionDto {
  @ApiProperty({
    description: 'Array of user UUIDs to act on',
    type: [String],
    minItems: 1,
  })
  @IsArray({ message: 'user_ids must be an array' })
  @ArrayMinSize(1, { message: 'user_ids must contain at least one ID' })
  @IsUUID('4', { each: true, message: 'each user_id must be a valid UUID v4' })
  user_ids: string[];

  @ApiProperty({
    description: 'Action to perform on the selected users',
    enum: BULK_ACTIONS,
  })
  @IsIn(BULK_ACTIONS, { message: `action must be one of: ${BULK_ACTIONS.join(', ')}` })
  action: 'suspend' | 'delete';

  @ApiPropertyOptional({ description: 'Reason for the bulk action', maxLength: 500 })
  @IsOptional()
  @IsString({ message: 'reason must be a string' })
  @MaxLength(500, { message: 'reason must not exceed 500 characters' })
  reason?: string;
}
