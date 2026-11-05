import { MigrationInterface, QueryRunner } from "typeorm";

export class UserSource1793783395576 implements MigrationInterface {
    name = 'UserSource1793783395576'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" ADD "source" character varying(8) NOT NULL DEFAULT 'local'`);
        await queryRunner.query(`ALTER TABLE "users" ADD "crmUserId" integer`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "crmUserId"`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "source"`);
    }

}
