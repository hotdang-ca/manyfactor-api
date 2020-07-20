import {MigrationInterface, QueryRunner} from "typeorm";

export class Fido2CredentialOptions1595262549942 implements MigrationInterface {
    name = 'Fido2CredentialOptions1595262549942'

    public async up(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "credential" ADD "publicKey" character varying`, undefined);
        await queryRunner.query(`ALTER TABLE "credential" ADD "fidoCounter" character varying`, undefined);
    }

    public async down(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "credential" DROP COLUMN "fidoCounter"`, undefined);
        await queryRunner.query(`ALTER TABLE "credential" DROP COLUMN "publicKey"`, undefined);
    }

}
