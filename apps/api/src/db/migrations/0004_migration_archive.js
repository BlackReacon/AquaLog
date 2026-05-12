import { sql } from 'kysely';

export async function up(db) {
    await db.schema
        .createTable('migration_archive')
        .addColumn('id', 'bigint', col => col.unsigned().autoIncrement().primaryKey())
        .addColumn('user_id', 'bigint', col => col.unsigned().notNull().references('users.id').onDelete('cascade'))
        .addColumn('original_json', sql`longtext`, col => col.notNull())
        .addColumn('source', 'varchar(40)', col => col.notNull().defaultTo('localstorage_v2'))
        .addColumn('imported_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
        .execute();

    await db.schema
        .createIndex('idx_migration_archive_user_imported')
        .on('migration_archive')
        .columns(['user_id', 'imported_at'])
        .execute();
}

export async function down(db) {
    await db.schema.dropTable('migration_archive').execute();
}
