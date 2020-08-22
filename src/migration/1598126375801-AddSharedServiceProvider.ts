import {MigrationInterface, QueryRunner} from "typeorm";

export class AddSharedServiceProvider1598126375801 implements MigrationInterface {
    name = 'AddSharedServiceProvider1598126375801'

    public async up(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`CREATE TABLE "shared_service_provider" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "name" character varying NOT NULL, "description" character varying NOT NULL, "phoneNumbers" character varying NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_7f04ed94060c8a320f09353ec2e" PRIMARY KEY ("id"))`, undefined);
    }

    public async down(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`DROP TABLE "shared_service_provider"`, undefined);
    }

}
