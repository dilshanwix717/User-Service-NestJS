import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsInt, Min, Max, IsIn, IsString } from 'class-validator';
import { Type } from 'class-transformer';
import { UserStatus } from '../../constants/user-status.constant';

export const SORT_FIELDS = ['created_at', 'updated_at', 'email', 'first_name'] as const;

// Maps URL-facing snake_case sort values to TypeORM entity property names.
// Must stay in sync with SORT_FIELDS above — add both together.
export const SORT_FIELD_MAP: Record<string, string> = {
  created_at: 'createdAt',
  updated_at: 'updatedAt',
  email: 'email',
  first_name: 'firstName',
};
const ORDER_VALUES = ['ASC', 'DESC'] as const;

export class SearchUsersDto {
  @ApiPropertyOptional({ description: 'Page number (1-indexed)', default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page must be an integer' })
  @Min(1, { message: 'page must be at least 1' })
  page?: number = 1;

  @ApiPropertyOptional({ description: 'Items per page', default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit must be an integer' })
  @Min(1, { message: 'limit must be at least 1' })
  @Max(100, { message: 'limit must not exceed 100' })
  limit?: number = 20;

  @ApiPropertyOptional({
    description: 'Sort field',
    enum: SORT_FIELDS,
    default: 'created_at',
  })
  @IsOptional()
  @IsIn(SORT_FIELDS, { message: `sort must be one of: ${SORT_FIELDS.join(', ')}` })
  sort?: string = 'created_at';

  @ApiPropertyOptional({
    description: 'Sort order',
    enum: ORDER_VALUES,
    default: 'DESC',
  })
  @IsOptional()
  @IsIn(ORDER_VALUES, { message: 'order must be ASC or DESC' })
  order?: 'ASC' | 'DESC' = 'DESC';

  @ApiPropertyOptional({ description: 'Free-text search across email, first_name, last_name' })
  @IsOptional()
  @IsString({ message: 'search must be a string' })
  search?: string;

  @ApiPropertyOptional({
    description: 'Filter by status',
    enum: Object.values(UserStatus),
  })
  @IsOptional()
  @IsIn(Object.values(UserStatus), {
    message: `status must be one of: ${Object.values(UserStatus).join(', ')}`,
  })
  status?: string;
}
