import {MigrationInterface, QueryRunner} from "typeorm";

export class AddRedirectAndUserHasRedirects1594673969259 implements MigrationInterface {
    name = 'AddRedirectAndUserHasRedirects1594673969259'

    public async up(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`CREATE TABLE "redirect" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "sourceType" character varying NOT NULL, "source" character varying NOT NULL, "destinationType" character varying NOT NULL, "destination" character varying NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "userId" uuid, CONSTRAINT "PK_36fa169d0f5d2761cdc3ab33b5e" PRIMARY KEY ("id"))`, undefined);
        await queryRunner.query(`CREATE INDEX "IDX_f3df3571310196dc716cd2a308" ON "redirect" ("source") `, undefined);
        await queryRunner.query(`CREATE INDEX "IDX_fc5b99ca3c04fe1a55f105ad50" ON "redirect" ("destination") `, undefined);
        await queryRunner.query(`ALTER TABLE "redirect" ADD CONSTRAINT "FK_c17937de5f4fabb9ca7d241c5c7" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`, undefined);
    }

    public async down(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "redirect" DROP CONSTRAINT "FK_c17937de5f4fabb9ca7d241c5c7"`, undefined);
        await queryRunner.query(`DROP INDEX "IDX_fc5b99ca3c04fe1a55f105ad50"`, undefined);
        await queryRunner.query(`DROP INDEX "IDX_f3df3571310196dc716cd2a308"`, undefined);
        await queryRunner.query(`DROP TABLE "redirect"`, undefined);
    }

}
