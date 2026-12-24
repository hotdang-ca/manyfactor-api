import { MigrationInterface, QueryRunner } from 'typeorm';

export class LoginChallengeExpiry1798150000000 implements MigrationInterface {
    public async up(db: QueryRunner) {
        // Outstanding Login Challenges predate authenticated subject binding.
        await db.query('DELETE FROM "challenge"');
        await db.query('ALTER TABLE "challenge" ADD "expiresAt" timestamptz NOT NULL');
    }

    public async down(db: QueryRunner) {
        await db.query('ALTER TABLE "challenge" DROP COLUMN "expiresAt"');
    }
}
