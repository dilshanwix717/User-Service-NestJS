import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDateOfBirthToUserProfiles1000000000003 implements MigrationInterface {
  name = 'AddDateOfBirthToUserProfiles1000000000003';
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        ALTER TABLE user_profiles 
        ADD COLUMN date_of_birth DATE NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user_profiles"
      DROP COLUMN IF EXISTS "date_of_birth"
    `);
  }
}
