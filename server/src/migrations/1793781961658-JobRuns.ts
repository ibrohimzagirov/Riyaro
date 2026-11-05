import { MigrationInterface, QueryRunner } from "typeorm";

export class JobRuns1793781961658 implements MigrationInterface {
    name = 'JobRuns1793781961658'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "job_runs" ("name" character varying(64) NOT NULL, "startedAt" TIMESTAMP WITH TIME ZONE, "okAt" TIMESTAMP WITH TIME ZONE, "failedAt" TIMESTAMP WITH TIME ZONE, "error" character varying(500), "durationMs" integer, "everySec" integer, "runs" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_b85618ada5b365476f91f989ed5" PRIMARY KEY ("name"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "job_runs"`);
    }

}
