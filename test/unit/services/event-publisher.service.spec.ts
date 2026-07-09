/**
 * @file event-publisher.service.spec.ts
 * @description Unit tests for EventPublisherService — verifies correct routing
 *   keys, payload shapes, and fire-and-forget error resilience.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { EventPublisherService } from '../../../src/services/event-publisher.service';
import { RabbitMQClient } from '../../../src/clients/rabbitmq.client';
import { OutboundRoutingKeys } from '../../../src/constants/rabbitmq-events.constant';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

describe('EventPublisherService', () => {
  let service: EventPublisherService;
  let rabbitMQClient: jest.Mocked<RabbitMQClient>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EventPublisherService,
        {
          provide: RabbitMQClient,
          useValue: { publish: jest.fn() },
        },
      ],
    }).compile();

    service = module.get(EventPublisherService);
    rabbitMQClient = module.get(RabbitMQClient);
    jest.clearAllMocks();
  });

  describe('publishProfileCreated', () => {
    it('should publish with correct routing key and payload', async () => {
      rabbitMQClient.publish.mockResolvedValue();

      await service.publishProfileCreated('user-1', 'test@example.com', 'trace-1');

      expect(rabbitMQClient.publish).toHaveBeenCalledWith(
        OutboundRoutingKeys.USER_PROFILE_CREATED,
        expect.objectContaining({ userId: 'user-1', email: 'test@example.com' }),
        'trace-1',
      );
    });
  });

  describe('publishProfileUpdated', () => {
    it('should publish with correct routing key and changes payload', async () => {
      rabbitMQClient.publish.mockResolvedValue();

      const changes = { first_name: { old: 'John', new: 'Jane' } };
      await service.publishProfileUpdated('user-1', changes, 'trace-1');

      expect(rabbitMQClient.publish).toHaveBeenCalledWith(
        OutboundRoutingKeys.USER_PROFILE_UPDATED,
        expect.objectContaining({ userId: 'user-1', changes }),
        'trace-1',
      );
    });
  });

  describe('publishProfileDeleted', () => {
    it('should publish with correct routing key', async () => {
      rabbitMQClient.publish.mockResolvedValue();

      await service.publishProfileDeleted('user-1', 'trace-1');

      expect(rabbitMQClient.publish).toHaveBeenCalledWith(
        OutboundRoutingKeys.USER_PROFILE_DELETED,
        expect.objectContaining({ userId: 'user-1' }),
        'trace-1',
      );
    });
  });

  describe('publishStatusChanged', () => {
    it('should publish with old and new status values', async () => {
      rabbitMQClient.publish.mockResolvedValue();

      await service.publishStatusChanged('user-1', 'active', 'suspended', 'trace-1');

      expect(rabbitMQClient.publish).toHaveBeenCalledWith(
        OutboundRoutingKeys.USER_STATUS_CHANGED,
        expect.objectContaining({
          userId: 'user-1',
          oldStatus: 'active',
          newStatus: 'suspended',
        }),
        'trace-1',
      );
    });
  });

  describe('error resilience (fire-and-forget)', () => {
    it('should not throw when RabbitMQ publish fails', async () => {
      rabbitMQClient.publish.mockRejectedValue(new Error('Connection refused'));

      await expect(
        service.publishProfileCreated('user-1', 'test@example.com'),
      ).resolves.not.toThrow();
    });

    it('should absorb errors for all publish methods', async () => {
      rabbitMQClient.publish.mockRejectedValue(new Error('Channel closed'));

      await expect(service.publishProfileUpdated('user-1', {})).resolves.not.toThrow();
      await expect(service.publishProfileDeleted('user-1')).resolves.not.toThrow();
      await expect(
        service.publishStatusChanged('user-1', 'active', 'suspended'),
      ).resolves.not.toThrow();
    });
  });
});
