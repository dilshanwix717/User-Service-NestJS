/**
 * @file event-consumer.service.spec.ts
 * @description Unit tests for EventConsumerService — inbound RabbitMQ event
 *   handling: user.account.created (upsert), account.banned (suspend).
 */

import { Test, TestingModule } from '@nestjs/testing';
import { EventConsumerService } from '../../../src/services/event-consumer.service';
import { RabbitMQClient } from '../../../src/clients/rabbitmq.client';
import { UserProfileRepository } from '../../../src/repositories/user-profile.repository';
import { UserActivityLogRepository } from '../../../src/repositories/user-activity-log.repository';
import { CacheService } from '../../../src/services/cache.service';
import { EventPublisherService } from '../../../src/services/event-publisher.service';
import { MockRabbitMQClient } from '../../mocks/rabbitmq.mock';
import { buildUserProfile } from '../../mocks/repositories.mock';
import { InboundRoutingKeys } from '../../../src/constants/rabbitmq-events.constant';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

describe('EventConsumerService', () => {
  let service: EventConsumerService;
  let mockRabbit: MockRabbitMQClient;
  let userProfileRepo: jest.Mocked<UserProfileRepository>;
  let activityLogRepo: jest.Mocked<UserActivityLogRepository>;
  let cacheService: jest.Mocked<CacheService>;
  let eventPublisher: jest.Mocked<EventPublisherService>;

  beforeEach(async () => {
    mockRabbit = new MockRabbitMQClient();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EventConsumerService,
        { provide: RabbitMQClient, useValue: mockRabbit },
        {
          provide: UserProfileRepository,
          useValue: { findById: jest.fn(), upsert: jest.fn(), update: jest.fn() },
        },
        {
          provide: UserActivityLogRepository,
          useValue: { logChange: jest.fn() },
        },
        {
          provide: CacheService,
          useValue: { invalidateProfile: jest.fn() },
        },
        {
          provide: EventPublisherService,
          useValue: {
            publishProfileCreated: jest.fn(),
            publishStatusChanged: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get(EventConsumerService);
    userProfileRepo = module.get(UserProfileRepository);
    activityLogRepo = module.get(UserActivityLogRepository);
    cacheService = module.get(CacheService);
    eventPublisher = module.get(EventPublisherService);

    // Trigger onModuleInit to register the handler
    service.onModuleInit();

    jest.clearAllMocks();
  });

  describe('user.account.created', () => {
    it('should upsert a stub profile and publish created event', async () => {
      userProfileRepo.upsert.mockResolvedValue(buildUserProfile());
      activityLogRepo.logChange.mockResolvedValue({} as any);
      eventPublisher.publishProfileCreated.mockResolvedValue();

      await mockRabbit.simulateInboundMessage(
        { userId: 'user-1', email: 'test@example.com' },
        InboundRoutingKeys.USER_ACCOUNT_CREATED,
        'msg-1',
      );

      expect(userProfileRepo.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'user-1', email: 'test@example.com', status: 'active' }),
      );
      expect(eventPublisher.publishProfileCreated).toHaveBeenCalledWith(
        'user-1',
        'test@example.com',
      );
    });

    it('should skip processing when userId or email is missing', async () => {
      await mockRabbit.simulateInboundMessage(
        { userId: 'user-1' }, // missing email
        InboundRoutingKeys.USER_ACCOUNT_CREATED,
        'msg-2',
      );

      expect(userProfileRepo.upsert).not.toHaveBeenCalled();
    });

    it('should throw when upsert fails (causes NACK)', async () => {
      userProfileRepo.upsert.mockRejectedValue(new Error('DB error'));

      await expect(
        mockRabbit.simulateInboundMessage(
          { userId: 'user-1', email: 'test@example.com' },
          InboundRoutingKeys.USER_ACCOUNT_CREATED,
          'msg-3',
        ),
      ).rejects.toThrow('DB error');
    });
  });

  describe('account.banned', () => {
    it('should suspend the profile and publish status-changed event', async () => {
      const profile = buildUserProfile({ id: 'user-1', status: 'active' });
      userProfileRepo.findById.mockResolvedValue(profile);
      userProfileRepo.update.mockResolvedValue({ ...profile, status: 'suspended' } as any);
      cacheService.invalidateProfile.mockResolvedValue();
      activityLogRepo.logChange.mockResolvedValue({} as any);
      eventPublisher.publishStatusChanged.mockResolvedValue();

      await mockRabbit.simulateInboundMessage(
        { userId: 'user-1' },
        InboundRoutingKeys.ACCOUNT_BANNED,
        'msg-4',
      );

      expect(userProfileRepo.update).toHaveBeenCalledWith('user-1', { status: 'suspended' });
      expect(cacheService.invalidateProfile).toHaveBeenCalledWith('user-1');
      expect(eventPublisher.publishStatusChanged).toHaveBeenCalledWith(
        'user-1',
        'active',
        'suspended',
      );
    });

    it('should skip when profile not found', async () => {
      userProfileRepo.findById.mockResolvedValue(null);

      await mockRabbit.simulateInboundMessage(
        { userId: 'unknown' },
        InboundRoutingKeys.ACCOUNT_BANNED,
        'msg-5',
      );

      expect(userProfileRepo.update).not.toHaveBeenCalled();
    });
  });
});
