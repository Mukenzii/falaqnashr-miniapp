import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * v2 1-bosqich poydevori:
 * - `audit_logs` — o'zgarmas audit jurnali (ADMIN_API.md §1.7);
 * - `app_config_version` — `GET /app-config` ETag uchun hisoblagich (D7).
 */
export class AddAuditLogsAndConfigVersion1791900000000 implements MigrationInterface {
  name = 'AddAuditLogsAndConfigVersion1791900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "audit_logs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "actor_id" uuid,
        "action" character varying(40) NOT NULL,
        "entity_type" character varying(40) NOT NULL,
        "entity_id" character varying(64) NOT NULL,
        "entity_label" character varying(200),
        "before" jsonb,
        "after" jsonb,
        "reason" character varying(500),
        "ip" character varying(64),
        "user_agent" character varying(500),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_audit_logs" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "audit_logs"
      ADD CONSTRAINT "FK_audit_logs_actor" FOREIGN KEY ("actor_id")
      REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_audit_logs_entity" ON "audit_logs" ("entity_type", "entity_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_audit_logs_actor" ON "audit_logs" ("actor_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_audit_logs_created_at" ON "audit_logs" ("created_at")`,
    );

    await queryRunner.query(`
      CREATE TABLE "app_config_version" (
        "id" smallint NOT NULL,
        "version" integer NOT NULL DEFAULT 0,
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_app_config_version" PRIMARY KEY ("id")
      )
    `);
    // Hisoblagich doimo mavjud bo'lsin — increment hech qachon bo'sh qatorga tushmasin.
    await queryRunner.query(`INSERT INTO "app_config_version" ("id", "version") VALUES (1, 0)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "app_config_version"`);
    await queryRunner.query(`DROP INDEX "IDX_audit_logs_created_at"`);
    await queryRunner.query(`DROP INDEX "IDX_audit_logs_actor"`);
    await queryRunner.query(`DROP INDEX "IDX_audit_logs_entity"`);
    await queryRunner.query(`ALTER TABLE "audit_logs" DROP CONSTRAINT "FK_audit_logs_actor"`);
    await queryRunner.query(`DROP TABLE "audit_logs"`);
  }
}
