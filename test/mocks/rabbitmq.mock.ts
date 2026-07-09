/**
 * @file rabbitmq.mock.ts
 * @description Mock RabbitMQClient for unit/integration tests. Captures published
 * events in-memory for assertion without requiring a real RabbitMQ connection.
 */

export interface CapturedEvent {
  eventType: string;
  payload: Record<string, unknown>;
  correlationId?: string;
}

export class MockRabbitMQClient {
  private publishedEvents: CapturedEvent[] = [];
  private connected = true;
  private messageHandler: ((payload: Record<string, unknown>, routingKey: string, messageId: string) => Promise<void>) | null = null;

  async publish(
    eventType: string,
    payload: Record<string, unknown>,
    correlationId?: string,
  ): Promise<void> {
    if (!this.connected) {
      throw new Error('MockRabbitMQ: not connected');
    }
    this.publishedEvents.push({ eventType, payload, correlationId });
  }

  isConnected(): boolean {
    return this.connected;
  }

  async ping(): Promise<boolean> {
    return this.connected;
  }

  setMessageHandler(
    handler: (payload: Record<string, unknown>, routingKey: string, messageId: string) => Promise<void>,
  ): void {
    this.messageHandler = handler;
  }

  // ── Test helpers ──────────────────────────────────────────────────────────

  reset(): void {
    this.publishedEvents = [];
    this.connected = true;
    this.messageHandler = null;
  }

  setConnected(connected: boolean): void {
    this.connected = connected;
  }

  getPublishedEvents(): CapturedEvent[] {
    return [...this.publishedEvents];
  }

  getEventsByType(eventType: string): CapturedEvent[] {
    return this.publishedEvents.filter((e) => e.eventType === eventType);
  }

  getLastEvent(): CapturedEvent | undefined {
    return this.publishedEvents[this.publishedEvents.length - 1];
  }

  wasEventPublished(eventType: string): boolean {
    return this.publishedEvents.some((e) => e.eventType === eventType);
  }

  /** Simulate an inbound message for testing the event consumer */
  async simulateInboundMessage(
    payload: Record<string, unknown>,
    routingKey: string,
    messageId = 'mock-msg-1',
  ): Promise<void> {
    if (this.messageHandler) {
      await this.messageHandler(payload, routingKey, messageId);
    }
  }
}
