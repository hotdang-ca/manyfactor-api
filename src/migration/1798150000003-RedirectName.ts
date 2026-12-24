import { MigrationInterface, QueryRunner } from 'typeorm';

export class RedirectName1798150000003 implements MigrationInterface {
    async up(db: QueryRunner) {
        await db.query('ALTER TABLE redirect ADD COLUMN name varchar');
        // Match String.trim() in the API, including non-breaking spaces and line breaks.
        const whitespace = ' \t\n\r\v\f\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff';
        await db.query(`UPDATE redirect SET name = COALESCE(
            NULLIF(btrim(source, $1), ''), 'Redirect ' || id::text
        )`, [whitespace]);
        await db.query('ALTER TABLE redirect ALTER COLUMN name SET NOT NULL');
    }

    async down(db: QueryRunner) {
        await db.query('ALTER TABLE redirect DROP COLUMN name');
    }
}
