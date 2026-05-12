import { sql } from 'kysely';

export async function up(db) {
    // Globale, read-only Spezies-Bibliothek (Seed). Idealwert-Bereiche
    // pro Art für die Stocking-/Kompatibilitäts-Logik.
    await db.schema
        .createTable('species')
        .addColumn('id', 'bigint', col => col.unsigned().autoIncrement().primaryKey())
        .addColumn('kind', sql`enum('fish','invert','plant')`, col => col.notNull())
        .addColumn('scientific_name', 'varchar(160)', col => col.notNull())
        .addColumn('common_de', 'varchar(160)')
        .addColumn('common_en', 'varchar(160)')
        .addColumn('min_tank_l', 'integer')
        .addColumn('min_temp', sql`decimal(4,1)`)
        .addColumn('max_temp', sql`decimal(4,1)`)
        .addColumn('min_ph', sql`decimal(3,1)`)
        .addColumn('max_ph', sql`decimal(3,1)`)
        .addColumn('min_kh', sql`decimal(4,1)`)
        .addColumn('max_kh', sql`decimal(4,1)`)
        .addColumn('min_gh', sql`decimal(4,1)`)
        .addColumn('max_gh', sql`decimal(4,1)`)
        .addColumn('max_size_cm', sql`decimal(5,1)`)
        .addColumn('schooling_min', 'integer')
        .addColumn('temperament', sql`enum('peaceful','semi','aggressive','solitary')`)
        .addColumn('water_zone', sql`enum('top','mid','bottom','all')`)
        .addColumn('light_level', sql`enum('low','medium','high')`)
        .addColumn('co2_required', 'boolean', col => col.notNull().defaultTo(false))
        .addColumn('growth_rate', sql`enum('slow','medium','fast')`)
        .addColumn('difficulty', sql`enum('beginner','intermediate','advanced')`)
        .addColumn('notes_md', 'text')
        .addColumn('source', 'varchar(80)')
        .addColumn('created_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
        .addUniqueConstraint('uq_species_scientific', ['scientific_name'])
        .execute();

    await db.schema
        .createIndex('idx_species_kind').on('species').column('kind').execute();
    await db.schema
        .createIndex('idx_species_common_de').on('species').column('common_de').execute();

    // Symmetrische Kompatibilitätsmatrix (Fisch ↔ Fisch, Fisch ↔ Pflanze).
    // Wir speichern nur eine Richtung (a < b) und die App löst beidseitig auf.
    await db.schema
        .createTable('species_compat')
        .addColumn('id', 'bigint', col => col.unsigned().autoIncrement().primaryKey())
        .addColumn('species_a_id', 'bigint', col => col.unsigned().notNull().references('species.id').onDelete('cascade'))
        .addColumn('species_b_id', 'bigint', col => col.unsigned().notNull().references('species.id').onDelete('cascade'))
        .addColumn('rating', sql`enum('ok','caution','no')`, col => col.notNull())
        .addColumn('note', 'varchar(255)')
        .addUniqueConstraint('uq_species_compat_pair', ['species_a_id', 'species_b_id'])
        .execute();

    // Bestand pro Becken, optional verknüpft mit species (oder nur Custom-Name).
    await db.schema
        .createTable('tank_species')
        .addColumn('id', 'bigint', col => col.unsigned().autoIncrement().primaryKey())
        .addColumn('tank_id', 'bigint', col => col.unsigned().notNull().references('tanks.id').onDelete('cascade'))
        .addColumn('species_id', 'bigint', col => col.unsigned().references('species.id').onDelete('set null'))
        .addColumn('custom_name', 'varchar(160)')
        .addColumn('count', 'integer', col => col.notNull().defaultTo(1))
        .addColumn('added_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
        .addColumn('removed_at', 'timestamp')
        .execute();

    await db.schema
        .createIndex('idx_tank_species_tank').on('tank_species').column('tank_id').execute();
}

export async function down(db) {
    await db.schema.dropTable('tank_species').execute();
    await db.schema.dropTable('species_compat').execute();
    await db.schema.dropTable('species').execute();
}
