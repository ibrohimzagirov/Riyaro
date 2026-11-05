import { MigrationInterface, QueryRunner } from "typeorm";

export class InitialSchema1793253795300 implements MigrationInterface {
    name = 'InitialSchema1793253795300'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "users" ("id" SERIAL NOT NULL, "tgId" character varying(32), "username" character varying(64), "name" character varying(120), "photoUrl" character varying(500), "role" character varying(16) NOT NULL DEFAULT 'member', "active" boolean NOT NULL DEFAULT true, "lastLoginAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_5f6503ed0cb2f93eef5d490081" ON "users"  ("tgId") WHERE "tgId" IS NOT NULL`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_9fef2618ca11b2d80731609e5d" ON "users"  ("username") WHERE "username" IS NOT NULL`);
        await queryRunner.query(`CREATE TABLE "login_links" ("nonce" character varying(32) NOT NULL, "tgId" character varying(32) NOT NULL, "usedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_666e73cb1c4c42aa803ea114513" PRIMARY KEY ("nonce"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "login_links"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_9fef2618ca11b2d80731609e5d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_5f6503ed0cb2f93eef5d490081"`);
        await queryRunner.query(`DROP TABLE "users"`);
    }

}
