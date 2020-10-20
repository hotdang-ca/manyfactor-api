import {MigrationInterface, QueryRunner} from "typeorm";

export class AddNameToDevices1603135930462 implements MigrationInterface {
    name = 'AddNameToDevices1603135930462'

    public async up(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "device" ADD "name" character varying`, undefined);
    }

    public async down(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "device" DROP COLUMN "name"`, undefined);
    }

}
