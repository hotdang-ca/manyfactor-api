import {MigrationInterface, QueryRunner} from "typeorm";

export class AddPhoneNumberToPhoneNumber1595794845628 implements MigrationInterface {
    name = 'AddPhoneNumberToPhoneNumber1595794845628'

    public async up(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "phone_number" ADD "phoneNumber" character varying NOT NULL`, undefined);
    }

    public async down(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "phone_number" DROP COLUMN "phoneNumber"`, undefined);
    }

}
