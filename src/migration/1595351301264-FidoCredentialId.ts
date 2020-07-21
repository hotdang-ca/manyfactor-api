import {MigrationInterface, QueryRunner} from "typeorm";

export class FidoCredentialId1595351301264 implements MigrationInterface {
    name = 'FidoCredentialId1595351301264'

    public async up(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "credential" DROP COLUMN "publicKey"`, undefined);
        await queryRunner.query(`ALTER TABLE "credential" ADD "fidoCredentialId" character varying`, undefined);
        await queryRunner.query(`ALTER TABLE "credential" ADD "fidoPublicKey" character varying`, undefined);
    }

    public async down(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "credential" DROP COLUMN "fidoPublicKey"`, undefined);
        await queryRunner.query(`ALTER TABLE "credential" DROP COLUMN "fidoCredentialId"`, undefined);
        await queryRunner.query(`ALTER TABLE "credential" ADD "publicKey" character varying`, undefined);
    }

}
