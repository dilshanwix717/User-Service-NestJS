/**
 * @file event-publisher.service.ts
 * @description Publishes user domain events to the user.events RabbitMQ exchange.
 *
 * Fire-and-forget: publishing failures are absorbed by RabbitMQClient's
 * in-memory buffer — they do not fail the originating HTTP request.
 */

import { Injectable } from '@nestjs/common';
import { RabbitMQClient } from '../clients/rabbitmq.client';
import { OutboundRoutingKeys } from '../constants/rabbitmq-events.constant';
import { logger } from '../utils/logger.util';

@Injectable()
export class EventPublisherService {
  constructor(private readonly rabbitMQClient: RabbitMQClient) {}

  async publishProfileCreated(
    userId: string,
    email: string,
    correlationId?: string,
  ): Promise<void> {
    await this.safePublish(
      OutboundRoutingKeys.USER_PROFILE_CREATED,
      { userId, email },
      correlationId,
    );
  }

  async publishProfileUpdated(
    userId: string,
    changes: Record<string, unknown>,
    correlationId?: string,
  ): Promise<void> {
    await this.safePublish(
      OutboundRoutingKeys.USER_PROFILE_UPDATED,
      { userId, changes },
      correlationId,
    );
  }

  async publishDobUpdated(
    userId: string,
    oldDOB: string,
    newDOB: string,
    correlationId?: string,
  ): Promise<void> {
    await this.safePublish(
      OutboundRoutingKeys.USER_DOB_UPDATED,
      { userId, oldDOB, newDOB },
      correlationId,
    );
  }

  async publishProfileDeleted(userId: string, correlationId?: string): Promise<void> {
    await this.safePublish(OutboundRoutingKeys.USER_PROFILE_DELETED, { userId }, correlationId);
  }

  async publishStatusChanged(
    userId: string,
    oldStatus: string,
    newStatus: string,
    correlationId?: string,
  ): Promise<void> {
    await this.safePublish(
      OutboundRoutingKeys.USER_STATUS_CHANGED,
      { userId, oldStatus, newStatus },
      correlationId,
    );
  }

  private async safePublish(
    eventType: string,
    payload: Record<string, unknown>,
    correlationId?: string,
  ): Promise<void> {
    try {
      await this.rabbitMQClient.publish(eventType, payload, correlationId);
    } catch (error) {
      logger.error('EventPublisherService: unexpected publish error', {
        eventType,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
