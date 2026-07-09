/**
 * @file user.e2e-spec.ts
 * @description End-to-end tests for the User Service HTTP API.
 *
 * These tests spin up the full NestJS application with mocked infrastructure
 * (in-memory repositories, mock Redis and RabbitMQ) to validate the complete
 * HTTP request/response cycle including guards, interceptors, filters, and pipes.
 *
 * Requires: docker-compose.test.yml for real infrastructure tests.
 * For CI without Docker, all infrastructure is mocked in-memory.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../src/app.module';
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

const INTERNAL_API_KEY = 'test-e2e-api-key';

jest.mock('../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

jest.mock('../../src/tracing/tracing.setup', () => ({
  setupTracing: jest.fn(),
}));

describe('User Service E2E', () => {
  let app: INestApplication;
  let userProfileRepo: MockUserProfileRepository;
  let activityLogRepo: MockUserActivityLogRepository;
  let redisClient: MockRedisClient;
  let rabbitMQClient: MockRabbitMQClient;

  beforeAll(async () => {
    userProfileRepo = new MockUserProfileRepository();
    activityLogRepo = new MockUserActivityLogRepository();
    redisClient = new MockRedisClient();
    rabbitMQClient = new MockRabbitMQClient();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(UserProfileRepository)
      .useValue(userProfileRepo)
      .overrideProvider(UserActivityLogRepository)
      .useValue(activityLogRepo)
      .overrideProvider(RedisClient)
      .useValue(redisClient)
      .overrideProvider(RabbitMQClient)
      .useValue(rabbitMQClient)
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(() => {
    userProfileRepo.reset();
    activityLogRepo.reset();
    redisClient.reset();
    rabbitMQClient.reset();
  });

  // ─── POST /users ─────────────────────────────────────────────────────────────

  describe('POST /users', () => {
    it('should create a user profile and return 201 with ServiceResponse envelope', async () => {
      const dto = {
        id: 'e2e-user-1',
        email: 'e2e@example.com',
        firstName: 'E2E',
        lastName: 'Test',
      };

      const res = await request(app.getHttpServer())
        .post('/users')
        .set('x-internal-api-key', INTERNAL_API_KEY)
        .send(dto)
        .expect(201);

      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe('Success');
      expect(res.body.data.id).toBe('e2e-user-1');
      expect(res.body.data.email).toBe('e2e@example.com');
      expect(res.body.timestamp).toBeDefined();
    });

    it('should return 409 Conflict when email is already taken', async () => {
      const dto = {
        id: 'e2e-user-1',
        email: 'conflict@example.com',
        firstName: 'First',
        lastName: 'User',
      };

      await request(app.getHttpServer())
        .post('/users')
        .set('x-internal-api-key', INTERNAL_API_KEY)
        .send(dto)
        .expect(201);

      const dto2 = { ...dto, id: 'e2e-user-2' }; // same email, different ID

      const res = await request(app.getHttpServer())
        .post('/users')
        .set('x-internal-api-key', INTERNAL_API_KEY)
        .send(dto2)
        .expect(409);

      expect(res.body.success).toBe(false);
    });

    it('should return 400 Bad Request for invalid DTO', async () => {
      const res = await request(app.getHttpServer())
        .post('/users')
        .set('x-internal-api-key', INTERNAL_API_KEY)
        .send({ email: 'not-an-email' }) // missing required fields
        .expect(400);

      expect(res.body.success).toBe(false);
    });

    it('should return 401 Unauthorized when X-Internal-API-Key is missing', async () => {
      await request(app.getHttpServer())
        .post('/users')
        .send({ id: 'x', email: 'x@x.com', firstName: 'X', lastName: 'Y' })
        .expect(401);
    });
  });

  // ─── GET /users/:id ──────────────────────────────────────────────────────────

  describe('GET /users/:id', () => {
    it('should return the user profile', async () => {
      const profile = buildUserProfile({ id: 'get-user-1', email: 'get@example.com' });
      userProfileRepo.seed(profile);

      const res = await request(app.getHttpServer())
        .get('/users/get-user-1')
        .set('x-internal-api-key', INTERNAL_API_KEY)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBe('get-user-1');
    });

    it('should return 404 Not Found for non-existent profile', async () => {
      const res = await request(app.getHttpServer())
        .get(`/users/00000000-0000-4000-8000-000000000001`)
        .set('x-internal-api-key', INTERNAL_API_KEY)
        .expect(404);

      expect(res.body.success).toBe(false);
    });

    it('should return 400 Bad Request for non-UUID id', async () => {
      await request(app.getHttpServer())
        .get('/users/not-a-uuid')
        .set('x-internal-api-key', INTERNAL_API_KEY)
        .expect(400);
    });
  });

  // ─── PUT /users/:id ──────────────────────────────────────────────────────────

  describe('PUT /users/:id', () => {
    it('should update and return the profile', async () => {
      const profile = buildUserProfile({ id: 'update-user-1', email: 'upd@example.com' });
      userProfileRepo.seed(profile);

      const res = await request(app.getHttpServer())
        .put('/users/update-user-1')
        .set('x-internal-api-key', INTERNAL_API_KEY)
        .send({ firstName: 'UpdatedName' })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.firstName).toBe('UpdatedName');
    });

    it('should return 404 when profile does not exist', async () => {
      await request(app.getHttpServer())
        .put(`/users/00000000-0000-4000-8000-000000000002`)
        .set('x-internal-api-key', INTERNAL_API_KEY)
        .send({ firstName: 'Ghost' })
        .expect(404);
    });
  });

  // ─── DELETE /users/:id ───────────────────────────────────────────────────────

  describe('DELETE /users/:id', () => {
    it('should soft-delete profile and return 200 with data: null', async () => {
      const profile = buildUserProfile({ id: 'del-user-1', email: 'del@example.com' });
      userProfileRepo.seed(profile);

      const res = await request(app.getHttpServer())
        .delete('/users/del-user-1')
        .set('x-internal-api-key', INTERNAL_API_KEY)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeNull();
    });
  });

  // ─── Health Endpoints (public, no API key needed) ──────────────────────────

  describe('GET /health/live', () => {
    it('should return 200 without API key', async () => {
      const res = await request(app.getHttpServer())
        .get('/health/live')
        .expect(200);

      expect(res.body.status).toBe('ok');
    });
  });

  // ─── Metrics (public, no API key needed) ───────────────────────────────────

  describe('GET /metrics', () => {
    it('should return Prometheus metrics without API key', async () => {
      await request(app.getHttpServer())
        .get('/metrics')
        .expect(200);
    });
  });
});
