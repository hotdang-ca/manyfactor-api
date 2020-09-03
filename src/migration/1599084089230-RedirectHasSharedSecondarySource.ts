import {MigrationInterface, QueryRunner} from "typeorm";

export class RedirectHasSharedSecondarySource1599084089230 implements MigrationInterface {
    name = 'RedirectHasSharedSecondarySource1599084089230'

    public async up(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "redirect" ADD "sharedSecondarySource" character varying`, undefined);
        await queryRunner.query(`CREATE INDEX "IDX_fb6e27698fcf285d77986d1335" ON "redirect" ("sharedSecondarySource") `, undefined);
    }

    public async down(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`DROP INDEX "IDX_fb6e27698fcf285d77986d1335"`, undefined);
        await queryRunner.query(`ALTER TABLE "redirect" DROP COLUMN "sharedSecondarySource"`, undefined);
    }

}
