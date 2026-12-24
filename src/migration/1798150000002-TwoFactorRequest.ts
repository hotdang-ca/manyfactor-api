import { MigrationInterface, QueryRunner } from 'typeorm';

export class TwoFactorRequest1798150000002 implements MigrationInterface {
    async up(db: QueryRunner) {
        await db.query(`CREATE TABLE two_factor_request (
            id uuid PRIMARY KEY,
            "redirectId" uuid NOT NULL REFERENCES redirect(id) ON DELETE CASCADE,
            "sourceType" varchar NOT NULL,
            sender varchar NOT NULL,
            "receivedAt" timestamptz NOT NULL,
            "expiresAt" timestamptz NOT NULL,
            status varchar NOT NULL CHECK (status IN ('held', 'delivered', 'expired'))
        )`);
        await db.query('CREATE INDEX request_inbox ON two_factor_request ("redirectId", status, "receivedAt")');
    }

    async down(db: QueryRunner) {
        await db.query('DROP TABLE two_factor_request');
    }
}
