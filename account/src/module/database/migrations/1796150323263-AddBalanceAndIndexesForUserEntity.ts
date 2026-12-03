import { MigrationInterface, QueryRunner } from "typeorm";

export class AddBalanceAndIndexesForUserEntity1796150323263 implements MigrationInterface {
    name = 'AddBalanceAndIndexesForUserEntity1796150323263'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "user" ADD "balance" character varying NOT NULL DEFAULT '0'`);
        await queryRunner.query(`COMMENT ON COLUMN "user"."balance" IS 'Баланс'`);
        await queryRunner.query(`ALTER TABLE "user" ADD "isDeleted" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`COMMENT ON COLUMN "user"."isDeleted" IS 'Был ли удален аккаунт'`);
        await queryRunner.query(`CREATE INDEX "IDX_a62473490b3e4578fd683235c5" ON "user"  ("login") `);
        await queryRunner.query(`CREATE INDEX "IDX_879e6347c8b70d3698eeefee76" ON "user"  ("user_id", "phone") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_879e6347c8b70d3698eeefee76"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a62473490b3e4578fd683235c5"`);
        await queryRunner.query(`COMMENT ON COLUMN "user"."isDeleted" IS 'Был ли удален аккаунт'`);
        await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "isDeleted"`);
        await queryRunner.query(`COMMENT ON COLUMN "user"."balance" IS 'Баланс'`);
        await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "balance"`);
    }

}
