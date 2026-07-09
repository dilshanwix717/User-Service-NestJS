import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserProfiles1000000000001 implements MigrationInterface {
  name = 'CreateUserProfiles1000000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create user_profiles table
    await queryRunner.query(`
      CREATE TABLE "user_profiles" (
        "id"          UUID         NOT NULL,
        "email"       VARCHAR(255) NOT NULL,
        "first_name"  VARCHAR(100) NOT NULL,
        "last_name"   VARCHAR(100) NOT NULL,
        "phone"       VARCHAR(20)  NULL,
        "address"     VARCHAR(500) NULL,
        "status"      VARCHAR(20)  NOT NULL DEFAULT 'active',
        "deleted_at"  TIMESTAMP    NULL,
        "created_at"  TIMESTAMP    NOT NULL DEFAULT now(),
        "updated_at"  TIMESTAMP    NOT NULL DEFAULT now(),
        CONSTRAINT "PK_user_profiles_id" PRIMARY KEY ("id")
      )
    `);

    // Unique index on email
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_user_profiles_email"
        ON "user_profiles" ("email")
    `);

    // Index on status for filtered queries
    await queryRunner.query(`
      CREATE INDEX "IDX_user_profiles_status"
        ON "user_profiles" ("status")
    `);

    // Index on created_at for sorting/pagination
    await queryRunner.query(`
      CREATE INDEX "IDX_user_profiles_created_at"
        ON "user_profiles" ("created_at")
    `);

    // GIN full-text search index for search across name + email
    await queryRunner.query(`
      CREATE INDEX "IDX_user_profiles_fts"
        ON "user_profiles"
        USING GIN (
          to_tsvector('english',
            coalesce(first_name, '') || ' ' ||
            coalesce(last_name, '')  || ' ' ||
            coalesce(email, '')
          )
        )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_user_profiles_fts"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_user_profiles_created_at"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_user_profiles_status"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_user_profiles_email"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "user_profiles"`);
  }
}
