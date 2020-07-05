import {MigrationInterface, QueryRunner} from "typeorm";

export class Challenge1593966081857 implements MigrationInterface {
    name = 'Challenge1593966081857'

    public async up(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`CREATE TABLE "challenge" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "type" character varying NOT NULL, "destination" character varying NOT NULL, "challenge" character varying NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_5f31455ad09ea6a836a06871b7a" PRIMARY KEY ("id"))`, undefined);
    }

    public async down(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`DROP TABLE "challenge"`, undefined);
    }

}
