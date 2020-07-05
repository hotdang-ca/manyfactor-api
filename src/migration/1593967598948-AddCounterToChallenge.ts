import {MigrationInterface, QueryRunner} from "typeorm";

export class AddCounterToChallenge1593967598948 implements MigrationInterface {
    name = 'AddCounterToChallenge1593967598948'

    public async up(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "challenge" ADD "hotpCounter" integer NOT NULL`, undefined);
    }

    public async down(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "challenge" DROP COLUMN "hotpCounter"`, undefined);
    }

}
