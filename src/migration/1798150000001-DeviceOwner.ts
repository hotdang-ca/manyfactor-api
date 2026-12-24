import { MigrationInterface, QueryRunner } from 'typeorm';

export class DeviceOwner1798150000001 implements MigrationInterface {
    public async up(db: QueryRunner) {
        // Legacy device links were user-supplied and cannot prove ownership.
        await db.query('ALTER TABLE "device" ADD "userId" uuid REFERENCES "user"("id")');
    }

    public async down(db: QueryRunner) {
        await db.query('ALTER TABLE "device" DROP COLUMN "userId"');
    }
}
