import {MigrationInterface, QueryRunner} from "typeorm";

export class UsersHaveSharedNumbers1598202561428 implements MigrationInterface {
    name = 'UsersHaveSharedNumbers1598202561428'

    public async up(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`CREATE TABLE "shared_phone_number_users_user" ("sharedPhoneNumberId" uuid NOT NULL, "userId" uuid NOT NULL, CONSTRAINT "PK_86dd017a176c3291709d8f5778c" PRIMARY KEY ("sharedPhoneNumberId", "userId"))`, undefined);
        await queryRunner.query(`CREATE INDEX "IDX_827496435e6fff8bfd250a1947" ON "shared_phone_number_users_user" ("sharedPhoneNumberId") `, undefined);
        await queryRunner.query(`CREATE INDEX "IDX_52a095a0e3fb5464d5faca22da" ON "shared_phone_number_users_user" ("userId") `, undefined);
        await queryRunner.query(`ALTER TABLE "shared_phone_number_users_user" ADD CONSTRAINT "FK_827496435e6fff8bfd250a19473" FOREIGN KEY ("sharedPhoneNumberId") REFERENCES "shared_phone_number"("id") ON DELETE CASCADE ON UPDATE NO ACTION`, undefined);
        await queryRunner.query(`ALTER TABLE "shared_phone_number_users_user" ADD CONSTRAINT "FK_52a095a0e3fb5464d5faca22dae" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`, undefined);
    }

    public async down(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "shared_phone_number_users_user" DROP CONSTRAINT "FK_52a095a0e3fb5464d5faca22dae"`, undefined);
        await queryRunner.query(`ALTER TABLE "shared_phone_number_users_user" DROP CONSTRAINT "FK_827496435e6fff8bfd250a19473"`, undefined);
        await queryRunner.query(`DROP INDEX "IDX_52a095a0e3fb5464d5faca22da"`, undefined);
        await queryRunner.query(`DROP INDEX "IDX_827496435e6fff8bfd250a1947"`, undefined);
        await queryRunner.query(`DROP TABLE "shared_phone_number_users_user"`, undefined);
    }

}
