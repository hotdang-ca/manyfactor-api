import {MigrationInterface, QueryRunner} from "typeorm";

export class UserCanSetPreferredLoginChallengeType1595026102406 implements MigrationInterface {
    name = 'UserCanSetPreferredLoginChallengeType1595026102406'

    public async up(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "user" ADD "preferredLoginMethod" character varying NOT NULL DEFAULT 'email'`, undefined);
        await queryRunner.query(`ALTER TABLE "user" ADD "additionalLoginMethod" character varying`, undefined);
    }

    public async down(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "additionalLoginMethod"`, undefined);
        await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "preferredLoginMethod"`, undefined);
    }

}
