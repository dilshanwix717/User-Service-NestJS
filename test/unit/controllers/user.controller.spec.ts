/**
 * @file user.controller.spec.ts
 * @description Unit tests for UserController — CRUD endpoints for user profiles.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { UserController } from '../../../src/controllers/user.controller';
import { UserService } from '../../../src/services/user.service';
import { CreateUserDto } from '../../../src/dtos/user/create-user.dto';
import { UpdateUserDto } from '../../../src/dtos/user/update-user.dto';
import { buildUserProfile } from '../../mocks/repositories.mock';
import { Request } from 'express';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

describe('UserController', () => {
  let controller: UserController;
  let userService: jest.Mocked<UserService>;

  const mockProfile = buildUserProfile();

  const mockReq = (traceId?: string): Partial<Request> => ({
    traceId: traceId ?? 'trace-123',
  } as any);

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UserController],
      providers: [
        {
          provide: UserService,
          useValue: {
            createProfile: jest.fn(),
            getProfile: jest.fn(),
            updateProfile: jest.fn(),
            deleteProfile: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get(UserController);
    userService = module.get(UserService);
  });

  describe('create()', () => {
    it('should call userService.createProfile and return the new profile', async () => {
      const dto: CreateUserDto = {
        id: mockProfile.id,
        email: mockProfile.email,
        firstName: mockProfile.firstName,
        lastName: mockProfile.lastName,
      } as CreateUserDto;

      userService.createProfile.mockResolvedValue(mockProfile);

      const result = await controller.create(dto, mockReq() as Request);

      expect(userService.createProfile).toHaveBeenCalledWith(dto, 'trace-123');
      expect(result).toBe(mockProfile);
    });
  });

  describe('findOne()', () => {
    it('should call userService.getProfile with the given id', async () => {
      userService.getProfile.mockResolvedValue(mockProfile);

      const result = await controller.findOne(mockProfile.id);

      expect(userService.getProfile).toHaveBeenCalledWith(mockProfile.id);
      expect(result).toBe(mockProfile);
    });
  });

  describe('update()', () => {
    it('should call userService.updateProfile and return the updated profile', async () => {
      const dto: UpdateUserDto = { firstName: 'Jane' } as UpdateUserDto;
      const updated = buildUserProfile({ firstName: 'Jane' });

      userService.updateProfile.mockResolvedValue(updated);

      const result = await controller.update(mockProfile.id, dto, mockReq() as Request);

      expect(userService.updateProfile).toHaveBeenCalledWith(mockProfile.id, dto, 'trace-123');
      expect(result).toBe(updated);
    });
  });

  describe('remove()', () => {
    it('should call userService.deleteProfile and return null', async () => {
      userService.deleteProfile.mockResolvedValue(undefined);

      const result = await controller.remove(mockProfile.id, mockReq() as Request);

      expect(userService.deleteProfile).toHaveBeenCalledWith(mockProfile.id, 'trace-123');
      expect(result).toBeNull();
    });
  });
});
