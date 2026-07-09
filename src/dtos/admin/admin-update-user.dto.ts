import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsIn } from 'class-validator';
import { UpdateUserDto } from '../user/update-user.dto';
import { UserStatus } from '../../constants/user-status.constant';

export class AdminUpdateUserDto extends UpdateUserDto {
  @ApiPropertyOptional({
    description: 'Account status (admin can change status)',
    enum: Object.values(UserStatus),
    example: 'suspended',
  })
  @IsOptional()
  @IsIn(Object.values(UserStatus), {
    message: `status must be one of: ${Object.values(UserStatus).join(', ')}`,
  })
  status?: string;
}
