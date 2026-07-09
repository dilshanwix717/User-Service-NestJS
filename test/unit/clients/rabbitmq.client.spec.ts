/**
 * @file rabbitmq.client.spec.ts
 * @description Unit tests for RabbitMQClient — publish, consume, buffering, idempotency.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { RabbitMQClient } from '../../../src/clients/rabbitmq.client';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

// Mock amqplib
const mockChannel = {
  prefetch: jest.fn().mockResolvedValue(undefined),
  assertExchange: jest.fn().mockResolvedValue(undefined),
  assertQueue: jest.fn().mockResolvedValue(undefined),
  bindQueue: jest.fn().mockResolvedValue(undefined),
  consume: jest.fn().mockResolvedValue(undefined),
  publish: jest.fn().mockReturnValue(true),
  close: jest.fn().mockResolvedValue(undefined),
  checkExchange: jest.fn().mockResolvedValue(undefined),
  ack: jest.fn(),
  nack: jest.fn(),
  on: jest.fn(),
};

const mockConnection = {
  createChannel: jest.fn().mockResolvedValue(mockChannel),
  close: jest.fn().mockResolvedValue(undefined),
  on: jest.fn(),
};

jest.mock('amqplib', () => ({
  connect: jest.fn().mockResolvedValue(mockConnection),
}));

describe('RabbitMQClient', () => {
  let service: RabbitMQClient;

  beforeEach(async () => {
    jest.clearAllMocks();

    // Reset mocks to resolved state
    mockChannel.prefetch.mockResolvedValue(undefined);
    mockChannel.assertExchange.mockResolvedValue(undefined);
    mockChannel.assertQueue.mockResolvedValue(undefined);
    mockChannel.bindQueue.mockResolvedValue(undefined);
    mockChannel.consume.mockResolvedValue(undefined);
    mockChannel.close.mockResolvedValue(undefined);
    mockConnection.createChannel.mockResolvedValue(mockChannel);
    mockConnection.close.mockResolvedValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RabbitMQClient,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const map: Record<string, any> = {
                'rabbitmq.url': 'amqp://guest:guest@localhost:5672',
                'rabbitmq.exchange': 'user.events',
                'rabbitmq.heartbeatInterval': 60,
                'rabbitmq.prefetchCount': 10,
              };
              return map[key];
            }),
          },
        },
      ],
    }).compile();

    service = module.get(RabbitMQClient);
    await service.onModuleInit();
  });

  describe('isConnected()', () => {
    it('should return true after successful connection', () => {
      expect(service.isConnected()).toBe(true);
    });
  });

  describe('ping()', () => {
    it('should return true when channel checkExchange succeeds', async () => {
      mockChannel.checkExchange.mockResolvedValue(undefined);
      expect(await service.ping()).toBe(true);
    });

    it('should return false when checkExchange throws', async () => {
      mockChannel.checkExchange.mockRejectedValue(new Error('Exchange not found'));
      expect(await service.ping()).toBe(false);
    });
  });

  describe('publish()', () => {
    it('should publish event to the exchange when connected', async () => {
      await service.publish('user.profile.updated', { userId: 'u1' }, 'trace-1');

      expect(mockChannel.publish).toHaveBeenCalledWith(
        'user.events',
        'user.profile.updated',
        expect.any(Buffer),
        expect.objectContaining({
          persistent: true,
          contentType: 'application/json',
        }),
      );
    });

    it('should buffer event when not connected', async () => {
      // Force disconnected state
      (service as any).connected = false;
      (service as any).channel = null;

      await service.publish('user.profile.created', { userId: 'u2' });

      expect(mockChannel.publish).not.toHaveBeenCalled();
      expect((service as any).eventBuffer.length).toBe(1);
    });

    it('should not publish duplicate messageIds', async () => {
      // Manually insert a messageId into the published set
      const fakeId = 'duplicate-message-id';
      (service as any).publishedMessageIds.add(fakeId);

      // Mock uuidv4 to return the duplicate
      jest.spyOn(require('uuid'), 'v4').mockReturnValueOnce(fakeId);

      await service.publish('user.profile.updated', { userId: 'u1' });

      expect(mockChannel.publish).not.toHaveBeenCalled();
    });
  });

  describe('setMessageHandler()', () => {
    it('should store the message handler', () => {
      const handler = jest.fn();
      service.setMessageHandler(handler);
      expect((service as any).messageHandler).toBe(handler);
    });
  });

  describe('onModuleDestroy()', () => {
    it('should close channel and connection gracefully', async () => {
      await service.onModuleDestroy();

      expect(mockChannel.close).toHaveBeenCalled();
      expect(mockConnection.close).toHaveBeenCalled();
      expect(service.isConnected()).toBe(false);
    });
  });
});
