import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261209051157 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "zernio_product_snapshot" drop constraint if exists "zernio_product_snapshot_product_id_unique";`);
    this.addSql(`create table if not exists "zernio_post_log" ("id" text not null, "product_id" text not null, "product_title" text null, "zernio_post_id" text null, "trigger_type" text check ("trigger_type" in ('manual', 'new_product', 'price_drop', 'back_in_stock')) not null default 'manual', "status" text not null default 'pending', "platforms" jsonb null, "scheduled_for" timestamptz null, "error_message" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "zernio_post_log_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_zernio_post_log_deleted_at" ON "zernio_post_log" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_zernio_post_log_product_id" ON "zernio_post_log" ("product_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_zernio_post_log_product_id_trigger_type" ON "zernio_post_log" ("product_id", "trigger_type") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_zernio_post_log_zernio_post_id" ON "zernio_post_log" ("zernio_post_id") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "zernio_product_snapshot" ("id" text not null, "product_id" text not null, "lowest_prices" jsonb null, "available" integer null, "status" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "zernio_product_snapshot_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_zernio_product_snapshot_product_id_unique" ON "zernio_product_snapshot" ("product_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_zernio_product_snapshot_deleted_at" ON "zernio_product_snapshot" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "zernio_settings" ("id" text not null, "default_profile_id" text null, "default_account_ids" jsonb null, "timezone" text not null default 'UTC', "storefront_url" text null, "utm_enabled" boolean not null default true, "auto_new_product" boolean not null default false, "auto_price_drop" boolean not null default false, "auto_back_in_stock" boolean not null default false, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "zernio_settings_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_zernio_settings_deleted_at" ON "zernio_settings" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "zernio_template" ("id" text not null, "name" text not null, "trigger_type" text check ("trigger_type" in ('manual', 'new_product', 'price_drop', 'back_in_stock')) not null default 'manual', "content" text not null, "account_ids" jsonb null, "is_active" boolean not null default true, "post_mode" text check ("post_mode" in ('publish', 'schedule', 'draft')) not null default 'draft', "delay_minutes" integer null, "publish_time" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "zernio_template_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_zernio_template_deleted_at" ON "zernio_template" ("deleted_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "zernio_post_log" cascade;`);

    this.addSql(`drop table if exists "zernio_product_snapshot" cascade;`);

    this.addSql(`drop table if exists "zernio_settings" cascade;`);

    this.addSql(`drop table if exists "zernio_template" cascade;`);
  }

}
