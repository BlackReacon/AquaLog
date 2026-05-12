import { sql } from 'kysely';

export async function up(db) {
    await db.schema
        .createTable('users')
        .addColumn('id', 'bigint', col => col.unsigned().autoIncrement().primaryKey())
        .addColumn('email', 'varchar(254)', col => col.notNull().unique())
        .addColumn('password_hash', 'varchar(255)', col => col.notNull())
        .addColumn('display_name', 'varchar(80)', col => col.notNull())
        .addColumn('mode', sql`enum('home','breeder','club')`, col => col.notNull().defaultTo('home'))
        .addColumn('locale', 'varchar(10)', col => col.notNull().defaultTo('de'))
        .addColumn('created_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
        .addColumn('updated_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`))
        .execute();

    await db.schema
        .createTable('organizations')
        .addColumn('id', 'bigint', col => col.unsigned().autoIncrement().primaryKey())
        .addColumn('name', 'varchar(120)', col => col.notNull())
        .addColumn('slug', 'varchar(80)', col => col.notNull().unique())
        .addColumn('type', sql`enum('club','family')`, col => col.notNull().defaultTo('club'))
        .addColumn('created_by_user_id', 'bigint', col => col.unsigned().notNull().references('users.id').onDelete('cascade'))
        .addColumn('created_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
        .addColumn('updated_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`))
        .execute();

    await db.schema
        .createTable('org_members')
        .addColumn('id', 'bigint', col => col.unsigned().autoIncrement().primaryKey())
        .addColumn('org_id', 'bigint', col => col.unsigned().notNull().references('organizations.id').onDelete('cascade'))
        .addColumn('user_id', 'bigint', col => col.unsigned().notNull().references('users.id').onDelete('cascade'))
        .addColumn('role', sql`enum('admin','member','readonly')`, col => col.notNull().defaultTo('member'))
        .addColumn('joined_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
        .addUniqueConstraint('uq_org_user', ['org_id', 'user_id'])
        .execute();

    await db.schema
        .createTable('refresh_tokens')
        .addColumn('id', 'bigint', col => col.unsigned().autoIncrement().primaryKey())
        .addColumn('user_id', 'bigint', col => col.unsigned().notNull().references('users.id').onDelete('cascade'))
        .addColumn('token_hash', 'varchar(64)', col => col.notNull().unique())
        .addColumn('expires_at', 'timestamp', col => col.notNull())
        .addColumn('revoked_at', 'timestamp')
        .addColumn('created_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
        .execute();

    await db.schema
        .createIndex('idx_refresh_tokens_user_id')
        .on('refresh_tokens')
        .column('user_id')
        .execute();
}

export async function down(db) {
    await db.schema.dropTable('refresh_tokens').execute();
    await db.schema.dropTable('org_members').execute();
    await db.schema.dropTable('organizations').execute();
    await db.schema.dropTable('users').execute();
}
