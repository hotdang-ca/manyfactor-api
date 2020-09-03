import {MigrationInterface, QueryRunner} from "typeorm";

export class AddSharedPhoneNumbers1598126622034 implements MigrationInterface {
    name = 'AddSharedPhoneNumbers1598126622034'

    public async up(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`CREATE TABLE "shared_phone_number" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "phoneNumber" character varying NOT NULL, "providerDescription" character varying NOT NULL, "locationDescription" character varying NOT NULL, "ExpiresAt" TIMESTAMP NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_0a0e58ea009af4560e65987b845" PRIMARY KEY ("id"))`, undefined);
    }

    public async down(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`DROP TABLE "shared_phone_number"`, undefined);
    }

}
