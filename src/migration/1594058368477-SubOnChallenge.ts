import {MigrationInterface, QueryRunner} from "typeorm";

export class SubOnChallenge1594058368477 implements MigrationInterface {
    name = 'SubOnChallenge1594058368477'

    public async up(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "challenge" ADD "sub" character varying NOT NULL`, undefined);
        await queryRunner.query(`CREATE INDEX "IDX_8073e48184e248294fc39e1667" ON "challenge" ("destination") `, undefined);
        await queryRunner.query(`CREATE INDEX "IDX_1971d841d60fac803b2b2c2513" ON "challenge" ("sub") `, undefined);
    }

    public async down(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`DROP INDEX "IDX_1971d841d60fac803b2b2c2513"`, undefined);
        await queryRunner.query(`DROP INDEX "IDX_8073e48184e248294fc39e1667"`, undefined);
        await queryRunner.query(`ALTER TABLE "challenge" DROP COLUMN "sub"`, undefined);
    }

}
