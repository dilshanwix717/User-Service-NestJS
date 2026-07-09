/**
 * @file user.integration.spec.ts
 * @description Integration tests for the User Service core flow.
 *
 * These tests wire the service layer with mock repositories and mock
 * infrastructure clients (Redis, RabbitMQ). No real database or
 * message broker connections are required.
 *
 * Run these separately from unit tests:
 *   jest --testPathPattern="integration"
 *
 * For tests against a real DB, use docker-compose.test.yml to spin up
 * PostgreSQL, Redis, and RabbitMQ first.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { UserService } from '../../src/services/user.service';
import { AdminService } from '../../src/services/admin.service';
import { CacheService } from '../../src/services/cache.service';
import { EventPublisherService } from '../../src/services/event-publisher.service';
import { EventConsumerService } from '../../src/services/event-consumer.service';
import { UserProfileRepository } from '../../src/repositories/user-profile.repository';
import { UserActivityLogRepository } from '../../src/repositories/user-activity-log.repository';
import { RedisClient } from '../../src/clients/redis.client';
import { RabbitMQClient } from '../../src/clients/rabbitmq.client';
import {
  MockUserProfileRepository,
  MockUserActivityLogRepository,
  buildUserProfile,
} from '../mocks/repositories.mock';
import { MockRedisClient } from '../mocks/redis.mock';
import { MockRabbitMQClient } from '../mocks/rabbitmq.mock';
import { CreateUserDto } from '../../src/dtos/user/create-user.dto';
import { UpdateUserDto } from '../../src/dtos/user/update-user.dto';
import { SearchUsersDto } from '../../src/dtos/admin/search-users.dto';
import { BulkActionDto } from '../../src/dtos/admin/bulk-action.dto';

jest.mock('../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

describe('User Service Integration', () => {
  let userService: UserService;
  let adminService: AdminService;
  let eventConsumerService: EventConsumerService;
  let userProfileRepo: MockUserProfileRepository;
  let activityLogRepo: MockUserActivityLogRepository;
  let redisClient: MockRedisClient;
  let rabbitMQClient: MockRabbitMQClient;

  beforeEach(async () => {
    userProfileRepo = new MockUserProfileRepository();
    activityLogRepo = new MockUserActivityLogRepository();
    redisClient = new MockRedisClient();
    rabbitMQClient = new MockRabbitMQClient();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        AdminService,
        CacheService,
        EventPublisherService,
        EventConsumerService,
        { provide: UserProfileRepository, useValue: userProfileRepo },
        { provide: UserActivityLogRepository, useValue: activityLogRepo },
        { provide: RedisClient, useValue: redisClient },
        { provide: RabbitMQClient, useValue: rabbitMQClient },
      ],
    }).compile();

    userService = module.get(UserService);
    adminService = module.get(AdminService);
    eventConsumerService = module.get(EventConsumerService);

    // Register message handler on mock
    const eventConsumer = module.get(EventConsumerService);
    rabbitMQClient.setMessageHandler(
      eventConsumer.handleMessage.bind(eventConsumer),
    );
  });

  afterEach(() => {
    userProfileRepo.reset();
    activityLogRepo.reset();
    redisClient.reset();
    rabbitMQClient.reset();
  });

  // ─── UserService ────────────────────────────────────────────────────────────

  describe('UserService.createProfile()', () => {
    it('should create a profile and populate the cache', async () => {
      const dto: CreateUserDto = {
        id: 'user-uuid-1',
        email: 'john@example.com',
        firstName: 'John',
        lastName: 'Doe',
      } as any;

      const result = await userService.createProfile(dto, 'trace-1');

      expect(result.id).toBe('user-uuid-1');
      expect(result.email).toBe('john@example.com');

      // Cache should be populated after creation
      const cached = await redisClient.get(`user:profile:user-uuid-1`);
      expect(cached).not.toBeNull();
    });

    it('should publish a user.profile.created event', async () => {
      const dto: CreateUserDto = {
        id: 'user-uuid-2',
        email: 'jane@example.com',
        firstName: 'Jane',
        lastName: 'Doe',
      } as any;

      await userService.createProfile(dto, 'trace-2');

      expect(rabbitMQClient.wasEventPublished('user.profile.created')).toBe(true);
    });

    it('should log an activity entry for PROFILE_CREATED', async () => {
      const dto: CreateUserDto = {
        id: 'user-uuid-3',
        email: 'bob@example.com',
        firstName: 'Bob',
        lastName: 'Smith',
      } as any;

      await userService.createProfile(dto, 'trace-3');

      const logs = activityLogRepo.getByAction('PROFILE_CREATED');
      expect(logs).toHaveLength(1);
      expect(logs[0].userId).toBe('user-uuid-3');
    });

    it('should throw ConflictException when email already exists', async () => {
      const dto: CreateUserDto = {
        id: 'user-uuid-1',
        email: 'john@example.com',
        firstName: 'John',
        lastName: 'Doe',
      } as any;

      await userService.createProfile(dto, 'trace-1');

      const dto2: CreateUserDto = {
        id: 'user-uuid-4',
        email: 'john@example.com', // same email
        firstName: 'John2',
        lastName: 'Doe2',
      } as any;

      await expect(userService.createProfile(dto2, 'trace-4')).rejects.toThrow(ConflictException);
    });
  });

  describe('UserService.getProfile()', () => {
    it('should return profile from cache on cache hit', async () => {
      const profile = buildUserProfile({ id: 'cached-user', email: 'cached@example.com' });
      userProfileRepo.seed(profile);

      // First call — populates cache
      await userService.getProfile('cached-user');

      // Second call — should hit cache
      const result = await userService.getProfile('cached-user');
      expect(result.id).toBe('cached-user');
    });

    it('should throw NotFoundException for non-existent profile', async () => {
      await expect(userService.getProfile('ghost-id')).rejects.toThrow(NotFoundException);
    });
  });

  describe('UserService.updateProfile()', () => {
    it('should update profile, invalidate cache, and publish event', async () => {
      const profile = buildUserProfile({ id: 'update-user', email: 'update@example.com' });
      userProfileRepo.seed(profile);

      // Warm cache
      await redisClient.set(`user:profile:update-user`, JSON.stringify(profile), 300);

      const dto: UpdateUserDto = { firstName: 'UpdatedName' } as any;
      const result = await userService.updateProfile('update-user', dto, 'trace-u');

      expect(result.firstName).toBe('UpdatedName');
      // Cache should be invalidated
      expect(await redisClient.get(`user:profile:update-user`)).toBeNull();
      expect(rabbitMQClient.wasEventPublished('user.profile.updated')).toBe(true);
    });

    it('should throw NotFoundException when profile does not exist', async () => {
      await expect(
        userService.updateProfile('nonexistent', { firstName: 'X' } as any, 'trace'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('UserService.deleteProfile()', () => {
    it('should soft-delete profile, invalidate cache, and publish event', async () => {
      const profile = buildUserProfile({ id: 'del-user', email: 'del@example.com' });
      userProfileRepo.seed(profile);

      await userService.deleteProfile('del-user', 'trace-d');

      const stored = await userProfileRepo.findById('del-user');
      expect(stored?.status).toBe('deleted');
      expect(stored?.deletedAt).toBeTruthy();
      expect(rabbitMQClient.wasEventPublished('user.profile.deleted')).toBe(true);
    });

    it('should throw NotFoundException when profile does not exist', async () => {
      await expect(userService.deleteProfile('nonexistent', 'trace')).rejects.toThrow(NotFoundException);
    });
  });

  // ─── AdminService ───────────────────────────────────────────────────────────

  describe('AdminService.searchUsers()', () => {
    it('should return paginated results', async () => {
      userProfileRepo.seed(buildUserProfile({ id: 'u1', email: 'a@example.com' }));
      userProfileRepo.seed(buildUserProfile({ id: 'u2', email: 'b@example.com' }));

      const query: SearchUsersDto = { page: 1, limit: 10 } as any;
      const result = await adminService.searchUsers(query);

      expect(result.data.length).toBe(2);
      expect(result.total).toBe(2);
    });
  });

  describe('AdminService.bulkAction()', () => {
    it('should bulk-suspend users', async () => {
      userProfileRepo.seed(buildUserProfile({ id: 'bulk-1', email: 'b1@example.com' }));
      userProfileRepo.seed(buildUserProfile({ id: 'bulk-2', email: 'b2@example.com' }));

      const dto: BulkActionDto = { ids: ['bulk-1', 'bulk-2'], action: 'suspend' } as any;
      const affected = await adminService.bulkAction(dto, 'admin-id', 'trace-bulk');

      expect(affected).toBe(2);

      const p1 = await userProfileRepo.findById('bulk-1');
      expect(p1?.status).toBe('suspended');
    });
  });

  // ─── EventConsumerService ───────────────────────────────────────────────────

  describe('EventConsumerService — user.account.created', () => {
    it('should auto-create a stub profile via upsert on user.account.created event', async () => {
      await rabbitMQClient.simulateInboundMessage(
        { userId: 'event-user-1', email: 'event@example.com' },
        'user.account.created',
        'msg-1',
      );

      const profile = await userProfileRepo.findById('event-user-1');
      expect(profile).not.toBeNull();
      expect(profile?.email).toBe('event@example.com');
    });

    it('should handle account.banned event by updating status to suspended', async () => {
      userProfileRepo.seed(buildUserProfile({ id: 'ban-user', email: 'ban@example.com', status: 'active' }));

      await rabbitMQClient.simulateInboundMessage(
        { userId: 'ban-user' },
        'account.banned',
        'msg-2',
      );

      const profile = await userProfileRepo.findById('ban-user');
      expect(profile?.status).toBe('suspended');
    });
  });
});
