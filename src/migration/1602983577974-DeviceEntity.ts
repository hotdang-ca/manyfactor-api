import {MigrationInterface, QueryRunner} from "typeorm";

export class DeviceEntity1602983577974 implements MigrationInterface {
    name = 'DeviceEntity1602983577974'

    public async up(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`CREATE TABLE "device" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "firebaseToken" character varying, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_2dc10972aa4e27c01378dad2c72" PRIMARY KEY ("id"))`, undefined);
    }

    public async down(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`DROP TABLE "device"`, undefined);
    }

}
