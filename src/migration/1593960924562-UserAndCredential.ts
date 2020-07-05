import {MigrationInterface, QueryRunner} from "typeorm";

export class UserAndCredential1593960924562 implements MigrationInterface {
    name = 'UserAndCredential1593960924562'

    public async up(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`CREATE TABLE "user" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "firstName" character varying NOT NULL, "lastName" character varying NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "credentialId" uuid, CONSTRAINT "REL_4336f39b406d2bd9630afc8820" UNIQUE ("credentialId"), CONSTRAINT "PK_cace4a159ff9f2512dd42373760" PRIMARY KEY ("id"))`, undefined);
        await queryRunner.query(`CREATE TABLE "credential" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "email" character varying NOT NULL, "sms" character varying, "deviceId" character varying, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_3a5169bcd3d5463cefeec78be82" PRIMARY KEY ("id"))`, undefined);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_f1ed1b21dc6939256ea7083518" ON "credential" ("email") `, undefined);
        await queryRunner.query(`ALTER TABLE "user" ADD CONSTRAINT "FK_4336f39b406d2bd9630afc8820d" FOREIGN KEY ("credentialId") REFERENCES "credential"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`, undefined);
    }

    public async down(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "user" DROP CONSTRAINT "FK_4336f39b406d2bd9630afc8820d"`, undefined);
        await queryRunner.query(`DROP INDEX "IDX_f1ed1b21dc6939256ea7083518"`, undefined);
        await queryRunner.query(`DROP TABLE "credential"`, undefined);
        await queryRunner.query(`DROP TABLE "user"`, undefined);
    }

}
