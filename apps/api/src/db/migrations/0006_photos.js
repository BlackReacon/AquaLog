import { sql } from 'kysely';

export async function up(db) {
    await db.schema
        .createTable('photos')
        .addColumn('id', 'bigint', col => col.unsigned().autoIncrement().primaryKey())
        .addColumn('tank_id', 'bigint', col => col.unsigned().notNull().references('tanks.id').onDelete('cascade'))
        .addColumn('uploaded_by_user_id', 'bigint', col => col.unsigned().notNull().references('users.id').onDelete('cascade'))
        // Verknüpfung zu konkretem Eintrag (optional)
        .addColumn('related_type', sql`enum('measurement','wc','stock','algae','general','animal','brood')`, col => col.notNull().defaultTo('general'))
        .addColumn('related_id', 'bigint', col => col.unsigned())
        // Aufnahme-Zeit (kann vom EXIF stammen) und DB-Zeit
        .addColumn('taken_at', 'datetime', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
        // Speicher-Pfade (relativ zum Upload-Root)
        .addColumn('original_path', 'varchar(255)', col => col.notNull())
        .addColumn('display_path', 'varchar(255)', col => col.notNull())
        .addColumn('thumb_path', 'varchar(255)', col => col.notNull())
        .addColumn('mime', 'varchar(60)', col => col.notNull().defaultTo('image/webp'))
        .addColumn('original_bytes', 'integer', col => col.unsigned())
        .addColumn('width', 'integer', col => col.unsigned())
        .addColumn('height', 'integer', col => col.unsigned())
        // Tags als JSON-Array von Strings; caption als kurzer Freitext
        .addColumn('tags', 'json')
        .addColumn('caption', 'varchar(500)')
        .addColumn('created_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
        .execute();

    await db.schema
        .createIndex('idx_photos_tank_taken')
        .on('photos')
        .columns(['tank_id', 'taken_at'])
        .execute();

    await db.schema
        .createIndex('idx_photos_related')
        .on('photos')
        .columns(['related_type', 'related_id'])
        .execute();
}

export async function down(db) {
    await db.schema.dropTable('photos').execute();
}
