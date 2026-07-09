import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserActivityLogs1000000000002 implements MigrationInterface {
  name = 'CreateUserActivityLogs1000000000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create user_activity_logs table
    await queryRunner.query(`
      CREATE TABLE "user_activity_logs" (
        "id"           UUID         NOT NULL DEFAULT gen_random_uuid(),
        "user_id"      UUID         NOT NULL,
        "action"       VARCHAR(100) NOT NULL,
        "changes"      JSONB        NULL,
        "performed_by" VARCHAR(255) NULL,
        "ip_address"   VARCHAR(45)  NULL,
        "trace_id"     VARCHAR(36)  NULL,
        "created_at"   TIMESTAMP    NOT NULL DEFAULT now(),
        CONSTRAINT "PK_user_activity_logs_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_user_activity_logs_user_id"
          FOREIGN KEY ("user_id")
          REFERENCES "user_profiles" ("id")
          ON DELETE CASCADE
      )
    `);

    // Composite index on (user_id, created_at) for per-user log queries
    await queryRunner.query(`
      CREATE INDEX "IDX_activity_logs_user_id_created_at"
        ON "user_activity_logs" ("user_id", "created_at")
    `);

    // Index on action for filtering by event type
    await queryRunner.query(`
      CREATE INDEX "IDX_activity_logs_action"
        ON "user_activity_logs" ("action")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_activity_logs_action"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_activity_logs_user_id_created_at"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "user_activity_logs"`);
  }
}
