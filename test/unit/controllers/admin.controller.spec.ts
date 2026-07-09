/**
 * @file admin.controller.spec.ts
 * @description Unit tests for AdminController — admin-only user management endpoints.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { AdminController } from '../../../src/controllers/admin.controller';
import { AdminService } from '../../../src/services/admin.service';
import { AdminOnlyGuard } from '../../../src/guards/admin-only.guard';
import { AdminUpdateUserDto } from '../../../src/dtos/admin/admin-update-user.dto';
import { SearchUsersDto } from '../../../src/dtos/admin/search-users.dto';
import { BulkActionDto } from '../../../src/dtos/admin/bulk-action.dto';
import { buildUserProfile } from '../../mocks/repositories.mock';
import { Request } from 'express';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

describe('AdminController', () => {
  let controller: AdminController;
  let adminService: jest.Mocked<AdminService>;

  const mockProfile = buildUserProfile();

  const mockReq = (userId = 'admin-user-id'): Partial<Request> => ({
    traceId: 'trace-456',
    headers: { 'x-user-id': userId },
  } as any);

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AdminController],
      providers: [
        {
          provide: AdminService,
          useValue: {
            searchUsers: jest.fn(),
            getUser: jest.fn(),
            adminUpdateUser: jest.fn(),
            bulkAction: jest.fn(),
          },
        },
      ],
    })
      .overrideGuard(AdminOnlyGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(AdminController);
    adminService = module.get(AdminService);
  });

  describe('search()', () => {
    it('should call adminService.searchUsers and return paginated result', async () => {
      const query: SearchUsersDto = { page: 1, limit: 10 } as SearchUsersDto;
      const paginatedResult = { data: [mockProfile], total: 1, page: 1, limit: 10 };

      adminService.searchUsers.mockResolvedValue(paginatedResult as any);

      const result = await controller.search(query);

      expect(adminService.searchUsers).toHaveBeenCalledWith(query);
      expect(result).toBe(paginatedResult);
    });
  });

  describe('findOne()', () => {
    it('should call adminService.getUser with the given id', async () => {
      adminService.getUser.mockResolvedValue(mockProfile);

      const result = await controller.findOne(mockProfile.id);

      expect(adminService.getUser).toHaveBeenCalledWith(mockProfile.id);
      expect(result).toBe(mockProfile);
    });
  });

  describe('update()', () => {
    it('should call adminService.adminUpdateUser with id, dto, performedBy, and traceId', async () => {
      const dto: AdminUpdateUserDto = { status: 'suspended' } as AdminUpdateUserDto;
      const updated = buildUserProfile({ status: 'suspended' });

      adminService.adminUpdateUser.mockResolvedValue(updated);

      const result = await controller.update(mockProfile.id, dto, mockReq() as Request);

      expect(adminService.adminUpdateUser).toHaveBeenCalledWith(
        mockProfile.id,
        dto,
        'admin-user-id',
        'trace-456',
      );
      expect(result).toBe(updated);
    });

    it('should fall back to "admin" when x-user-id header is missing', async () => {
      const dto: AdminUpdateUserDto = { status: 'active' } as AdminUpdateUserDto;
      const req = { traceId: 'trace-456', headers: {} } as any;

      adminService.adminUpdateUser.mockResolvedValue(mockProfile);

      await controller.update(mockProfile.id, dto, req as Request);

      expect(adminService.adminUpdateUser).toHaveBeenCalledWith(
        mockProfile.id,
        dto,
        'admin',
        'trace-456',
      );
    });
  });

  describe('bulkAction()', () => {
    it('should call adminService.bulkAction and return affected count', async () => {
      const dto: BulkActionDto = { ids: ['id1', 'id2'], action: 'suspend' } as BulkActionDto;

      adminService.bulkAction.mockResolvedValue(2);

      const result = await controller.bulkAction(dto, mockReq() as Request);

      expect(adminService.bulkAction).toHaveBeenCalledWith(dto, 'admin-user-id', 'trace-456');
      expect(result).toEqual({ affected: 2 });
    });
  });
});
