import {MigrationInterface, QueryRunner} from "typeorm";

export class AddYubiKeyIdentity1594851290882 implements MigrationInterface {
    name = 'AddYubiKeyIdentity1594851290882'

    public async up(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "credential" ADD "yubikeyIdentifier" character varying`, undefined);
    }

    public async down(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "credential" DROP COLUMN "yubikeyIdentifier"`, undefined);
    }

}
