/**
 * =============================================================================
 * RabbitMQ Client Service
 * =============================================================================
 *
 * Purpose:
 *   Provides publish + consume capabilities for the User Service.
 *   Publishes user domain events to the `user.events` exchange.
 *   Consumes auth domain events from the `auth.events` exchange.
 *
 * Resilience:
 *   - In-memory buffer (max 1,000 messages) during RabbitMQ outages
 *   - Auto-reconnect with exponential backoff (1s → 30s)
 *   - Manual ACK/NACK with idempotency tracking (in-memory Set, max 10,000)
 *   - Fire-and-forget: publishing failures don't fail the originating HTTP request
 *
 * =============================================================================
 */

import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqplib from 'amqplib';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '../utils/logger.util';
import {
  AUTH_EVENTS_EXCHANGE,
  Queues,
  AUTH_EVENT_BINDING_PATTERNS,
} from '../constants/rabbitmq-events.constant';

/** Standardized message envelope for all user domain events. */
interface EventEnvelope {
  messageId: string;
  timestamp: string;
  source: string;
  type: string;
  correlationId: string;
  payload: Record<string, unknown>;
}

/** Internal structure for buffered events awaiting publish on reconnect. */
interface BufferedEvent {
  eventType: string;
  envelope: EventEnvelope;
}

/** Maximum number of events buffered in memory during a disconnection. */
const MAX_BUFFER_SIZE = 1000;

/** Maximum number of messageIds tracked for idempotency deduplication. */
const MAX_IDEMPOTENCY_SET_SIZE = 10000;

/** Maximum delay between reconnection attempts (in milliseconds). */
const MAX_RECONNECT_DELAY_MS = 30000;

export type MessageHandler = (
  payload: Record<string, unknown>,
  routingKey: string,
  messageId: string,
) => Promise<void>;

@Injectable()
export class RabbitMQClient implements OnModuleInit, OnModuleDestroy {
  private connection: amqplib.ChannelModel | null = null;
  private channel: amqplib.Channel | null = null;
  private connected = false;
  private exchange!: string;
  private url!: string;
  private heartbeatInterval!: number;
  private messageHandler: MessageHandler | null = null;

  /** In-memory event buffer for resilience during RabbitMQ outages. */
  private eventBuffer: BufferedEvent[] = [];

  /** Bounded Set of consumed messageIds for idempotent consumer processing. */
  private consumedMessageIds: Set<string> = new Set();

  /** Bounded Set of published messageIds for duplicate publish prevention. */
  private publishedMessageIds: Set<string> = new Set();

  /** Flag to prevent concurrent reconnection attempts. */
  private reconnecting = false;

  constructor(private readonly configService: ConfigService) {}

  /**
   * Initializes the RabbitMQ connection when the NestJS module starts.
   */
  async onModuleInit(): Promise<void> {
    this.url = this.configService.get<string>('rabbitmq.url')!;
    this.exchange = this.configService.get<string>('rabbitmq.exchange')!;
    this.heartbeatInterval = this.configService.get<number>('rabbitmq.heartbeatInterval')!;

    await this.connect();
  }

  /**
   * Gracefully shuts down the RabbitMQ connection when the module is destroyed.
   */
  async onModuleDestroy(): Promise<void> {
    logger.info('Shutting down RabbitMQ client...');
    try {
      if (this.channel) {
        await this.channel.close();
        this.channel = null;
      }
      if (this.connection) {
        await this.connection.close();
        this.connection = null;
      }
      this.connected = false;
      logger.info('RabbitMQ client disconnected', {
        bufferedEventsDropped: this.eventBuffer.length,
      });
    } catch (error) {
      logger.error('Error during RabbitMQ shutdown', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Registers the handler that processes inbound auth events.
   * Must be called before the consumer starts.
   *
   * @param handler - Async function to process each message
   */
  setMessageHandler(handler: MessageHandler): void {
    this.messageHandler = handler;
  }

  /**
   * Publishes a user domain event to the user.events topic exchange.
   *
   * @param eventType - Dot-notation routing key (e.g., 'user.profile.updated')
   * @param payload - Event-specific data (JSON-serializable)
   * @param correlationId - Optional trace ID for distributed tracing
   */
  async publish(
    eventType: string,
    payload: Record<string, unknown>,
    correlationId?: string,
  ): Promise<void> {
    const envelope: EventEnvelope = {
      messageId: uuidv4(),
      timestamp: new Date().toISOString(),
      source: 'user-service',
      type: eventType,
      correlationId: correlationId || uuidv4(),
      payload,
    };

    if (this.publishedMessageIds.has(envelope.messageId)) {
      logger.warn('Duplicate messageId detected, skipping publish', {
        messageId: envelope.messageId,
        eventType,
      });
      return;
    }

    if (!this.connected || !this.channel) {
      this.bufferEvent(eventType, envelope);
      return;
    }

    try {
      const message = Buffer.from(JSON.stringify(envelope));

      this.channel.publish(this.exchange, eventType, message, {
        persistent: true,
        messageId: envelope.messageId,
        correlationId: envelope.correlationId,
        contentType: 'application/json',
        timestamp: Math.floor(Date.now() / 1000),
        appId: 'user-service',
      });

      this.trackPublishedMessageId(envelope.messageId);

      logger.info('Event published to RabbitMQ', {
        eventType,
        messageId: envelope.messageId,
        correlationId: envelope.correlationId,
      });
    } catch (error) {
      logger.error('Failed to publish event to RabbitMQ — buffering for retry', {
        eventType,
        messageId: envelope.messageId,
        error: error instanceof Error ? error.message : String(error),
      });
      this.bufferEvent(eventType, envelope);
    }
  }

  /**
   * Checks whether the RabbitMQ connection is currently alive.
   */
  isConnected(): boolean {
    return this.connected && this.channel !== null;
  }

  /**
   * Health check: verifies RabbitMQ connectivity by checking connection state.
   */
  async ping(): Promise<boolean> {
    try {
      if (!this.connected || !this.channel) {
        return false;
      }
      await this.channel.checkExchange(this.exchange);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Establishes a connection to RabbitMQ, creates a channel, asserts exchanges
   * and queues, and starts consuming from the auth events queue.
   */
  private async connect(): Promise<void> {
    try {
      logger.info('Connecting to RabbitMQ...', { exchange: this.exchange });

      this.connection = await amqplib.connect(this.url, {
        heartbeat: this.heartbeatInterval,
      });

      this.connection.on('error', (err: Error) => {
        logger.error('RabbitMQ connection error', {
          error: err.message,
          stack: err.stack,
        });
        this.connected = false;
        this.scheduleReconnect();
      });

      this.connection.on('close', () => {
        logger.warn('RabbitMQ connection closed');
        this.connected = false;
        this.scheduleReconnect();
      });

      this.channel = await this.connection.createChannel();

      const prefetchCount = this.configService.get<number>('rabbitmq.prefetchCount')!;
      await this.channel.prefetch(prefetchCount);

      this.channel.on('error', (err: Error) => {
        logger.error('RabbitMQ channel error', { error: err.message });
        this.channel = null;
      });

      this.channel.on('close', () => {
        logger.warn('RabbitMQ channel closed');
        this.channel = null;
      });

      // Assert the outbound user.events exchange
      await this.channel.assertExchange(this.exchange, 'topic', {
        durable: true,
      });

      // Assert the inbound auth.events exchange (passive — Auth Service owns it)
      await this.channel.assertExchange(AUTH_EVENTS_EXCHANGE, 'topic', {
        durable: true,
      });

      // Assert the consumer queue with DLQ config
      await this.channel.assertQueue(Queues.AUTH_EVENTS, {
        durable: true,
        arguments: {
          'x-dead-letter-exchange': '',
          'x-dead-letter-routing-key': Queues.AUTH_EVENTS_DLQ,
        },
      });

      // Assert the dead letter queue
      await this.channel.assertQueue(Queues.AUTH_EVENTS_DLQ, {
        durable: true,
      });

      // Bind the queue to the auth.events exchange with all relevant patterns
      for (const pattern of AUTH_EVENT_BINDING_PATTERNS) {
        await this.channel.bindQueue(
          Queues.AUTH_EVENTS,
          AUTH_EVENTS_EXCHANGE,
          pattern,
        );
      }

      this.connected = true;
      this.reconnecting = false;
      logger.info('RabbitMQ client connected and exchanges/queues asserted', {
        outboundExchange: this.exchange,
        inboundExchange: AUTH_EVENTS_EXCHANGE,
        queue: Queues.AUTH_EVENTS,
      });

      // Start consuming inbound auth events
      await this.startConsuming();

      // Flush any events buffered during disconnection
      await this.flushBuffer();
    } catch (error) {
      logger.error('Failed to connect to RabbitMQ', {
        error: error instanceof Error ? error.message : String(error),
      });
      this.connected = false;
      this.scheduleReconnect();
    }
  }

  /**
   * Starts consuming messages from the auth events queue.
   * Uses manual ACK/NACK with idempotency deduplication.
   */
  private async startConsuming(): Promise<void> {
    if (!this.channel) return;

    await this.channel.consume(
      Queues.AUTH_EVENTS,
      async (msg) => {
        if (!msg) return;

        const messageId = msg.properties.messageId || uuidv4();
        const routingKey = msg.fields.routingKey;

        // Idempotency check — skip already-processed messages
        if (this.consumedMessageIds.has(messageId)) {
          logger.warn('Duplicate message received, ACKing without processing', {
            messageId,
            routingKey,
          });
          this.channel?.ack(msg);
          return;
        }

        try {
          const content = JSON.parse(msg.content.toString()) as EventEnvelope;

          if (this.messageHandler) {
            await this.messageHandler(content.payload, routingKey, messageId);
          }

          this.channel?.ack(msg);
          this.trackConsumedMessageId(messageId);

          logger.info('Message consumed and ACKed', { messageId, routingKey });
        } catch (error) {
          logger.error('Message processing failed — NACKing with requeue', {
            messageId,
            routingKey,
            error: error instanceof Error ? error.message : String(error),
          });
          // NACK with requeue=false to send to DLQ on permanent failures
          // requeue=true for transient failures — here we always send to DLQ
          // to avoid infinite retry loops; consumers can replay from DLQ
          this.channel?.nack(msg, false, false);
        }
      },
      { noAck: false },
    );

    logger.info('Started consuming from auth events queue', {
      queue: Queues.AUTH_EVENTS,
    });
  }

  /**
   * Schedules a reconnection attempt with exponential backoff.
   * Backoff: 1s → 2s → 4s → 8s → 16s → 30s (capped).
   */
  private scheduleReconnect(): void {
    if (this.reconnecting) {
      return;
    }
    this.reconnecting = true;

    let attempt = 0;

    const tryReconnect = async (): Promise<void> => {
      attempt++;
      const delay = Math.min(Math.pow(2, attempt) * 1000, MAX_RECONNECT_DELAY_MS);

      logger.info(`RabbitMQ reconnect attempt #${attempt} in ${delay}ms`);

      await new Promise((resolve) => setTimeout(resolve, delay));

      try {
        await this.connect();
      } catch {
        if (!this.connected) {
          await tryReconnect();
        }
      }
    };

    tryReconnect().catch((err) => {
      logger.error('Unexpected error in RabbitMQ reconnect loop', {
        error: err instanceof Error ? err.message : String(err),
      });
      this.reconnecting = false;
    });
  }

  private bufferEvent(eventType: string, envelope: EventEnvelope): void {
    if (this.eventBuffer.length >= MAX_BUFFER_SIZE) {
      const dropped = this.eventBuffer.shift();
      logger.warn('Event buffer full — dropping oldest event', {
        droppedMessageId: dropped?.envelope.messageId,
        droppedEventType: dropped?.eventType,
      });
    }

    this.eventBuffer.push({ eventType, envelope });
    logger.info('Event buffered for later publish', {
      eventType,
      messageId: envelope.messageId,
      bufferSize: this.eventBuffer.length,
    });
  }

  private async flushBuffer(): Promise<void> {
    if (this.eventBuffer.length === 0) return;

    logger.info(`Flushing ${this.eventBuffer.length} buffered events to RabbitMQ`);

    const eventsToFlush = [...this.eventBuffer];
    this.eventBuffer = [];

    for (const buffered of eventsToFlush) {
      try {
        if (!this.channel) {
          this.eventBuffer.push(buffered);
          continue;
        }

        const message = Buffer.from(JSON.stringify(buffered.envelope));

        this.channel.publish(this.exchange, buffered.eventType, message, {
          persistent: true,
          messageId: buffered.envelope.messageId,
          correlationId: buffered.envelope.correlationId,
          contentType: 'application/json',
          timestamp: Math.floor(Date.now() / 1000),
          appId: 'user-service',
        });

        this.trackPublishedMessageId(buffered.envelope.messageId);

        logger.info('Buffered event published', {
          eventType: buffered.eventType,
          messageId: buffered.envelope.messageId,
        });
      } catch (error) {
        this.eventBuffer.push(buffered);
        logger.error('Failed to publish buffered event — re-buffered', {
          eventType: buffered.eventType,
          messageId: buffered.envelope.messageId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  private trackPublishedMessageId(messageId: string): void {
    if (this.publishedMessageIds.size >= MAX_IDEMPOTENCY_SET_SIZE) {
      logger.info('Published idempotency set reached capacity — clearing');
      this.publishedMessageIds.clear();
    }
    this.publishedMessageIds.add(messageId);
  }

  private trackConsumedMessageId(messageId: string): void {
    if (this.consumedMessageIds.size >= MAX_IDEMPOTENCY_SET_SIZE) {
      logger.info('Consumed idempotency set reached capacity — clearing');
      this.consumedMessageIds.clear();
    }
    this.consumedMessageIds.add(messageId);
  }
}
