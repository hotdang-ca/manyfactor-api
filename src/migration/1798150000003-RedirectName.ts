import { MigrationInterface, QueryRunner } from 'typeorm';

export class RedirectName1798150000003 implements MigrationInterface {
    async up(db: QueryRunner) {
        await db.query('ALTER TABLE redirect ADD COLUMN name varchar');
        await db.query(`UPDATE redirect SET name = COALESCE(
            NULLIF(trim(source), ''), 'Redirect ' || id::text
        )`);
        await db.query('ALTER TABLE redirect ALTER COLUMN name SET NOT NULL');
    }

    async down(db: QueryRunner) {
        await db.query('ALTER TABLE redirect DROP COLUMN name');
    }
}
