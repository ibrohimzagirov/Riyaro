import { MigrationInterface, QueryRunner } from "typeorm";

export class AuditEvents1793781826666 implements MigrationInterface {
    name = 'AuditEvents1793781826666'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "audit_events" ("id" SERIAL NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "actorId" integer, "actorName" character varying(120), "action" character varying(64) NOT NULL, "targetType" character varying(32), "targetId" character varying(64), "data" jsonb, "requestId" character varying(64), CONSTRAINT "PK_910f64d901a5c3e9878f0d4a407" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_7f51b93a1819ea59b9df7d9855" ON "audit_events"  ("createdAt") `);
        await queryRunner.query(`CREATE INDEX "IDX_9e76ea4cc84a0e407c5a3aeb05" ON "audit_events"  ("actorId") `);
        await queryRunner.query(`CREATE INDEX "IDX_68d908019304f757740bc47a0a" ON "audit_events"  ("action") `);
        await queryRunner.query(`CREATE INDEX "IDX_87f9b612659a62dcd4fcf68c85" ON "audit_events"  ("targetType", "targetId") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_87f9b612659a62dcd4fcf68c85"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_68d908019304f757740bc47a0a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_9e76ea4cc84a0e407c5a3aeb05"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_7f51b93a1819ea59b9df7d9855"`);
        await queryRunner.query(`DROP TABLE "audit_events"`);
    }

}
