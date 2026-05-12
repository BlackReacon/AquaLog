import { sql } from 'kysely';

export async function up(db) {
    await db.schema
        .createTable('measurements')
        .addColumn('id', 'bigint', col => col.unsigned().autoIncrement().primaryKey())
        .addColumn('tank_id', 'bigint', col => col.unsigned().notNull().references('tanks.id').onDelete('cascade'))
        .addColumn('taken_at', 'datetime', col => col.notNull())
        .addColumn('temp', sql`decimal(6,2)`)
        .addColumn('ph', sql`decimal(4,2)`)
        .addColumn('kh', sql`decimal(6,2)`)
        .addColumn('gh', sql`decimal(6,2)`)
        .addColumn('no2', sql`decimal(8,4)`)
        .addColumn('no3', sql`decimal(8,2)`)
        .addColumn('nh4', sql`decimal(8,4)`)
        .addColumn('co2', sql`decimal(6,2)`)
        .addColumn('notes', 'text')
        .addColumn('created_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
        .addColumn('updated_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`))
        .execute();

    await db.schema
        .createIndex('idx_measurements_tank_taken')
        .on('measurements')
        .columns(['tank_id', 'taken_at'])
        .execute();

    await db.schema
        .createTable('water_changes')
        .addColumn('id', 'bigint', col => col.unsigned().autoIncrement().primaryKey())
        .addColumn('tank_id', 'bigint', col => col.unsigned().notNull().references('tanks.id').onDelete('cascade'))
        .addColumn('changed_at', 'datetime', col => col.notNull())
        .addColumn('percent', sql`tinyint unsigned`, col => col.notNull())
        .addColumn('volume_l', sql`decimal(10,2)`)
        .addColumn('notes', 'text')
        .addColumn('created_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
        .execute();

    await db.schema
        .createIndex('idx_water_changes_tank_changed')
        .on('water_changes')
        .columns(['tank_id', 'changed_at'])
        .execute();

    await db.schema
        .createTable('stock_events')
        .addColumn('id', 'bigint', col => col.unsigned().autoIncrement().primaryKey())
        .addColumn('tank_id', 'bigint', col => col.unsigned().notNull().references('tanks.id').onDelete('cascade'))
        .addColumn('occurred_at', 'datetime', col => col.notNull())
        .addColumn('action', sql`enum('add','remove')`, col => col.notNull())
        .addColumn('species_id', 'bigint', col => col.unsigned())
        .addColumn('custom_name', 'varchar(120)')
        .addColumn('count', 'integer', col => col.notNull())
        .addColumn('notes', 'text')
        .addColumn('created_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
        .execute();

    await db.schema
        .createIndex('idx_stock_events_tank_occurred')
        .on('stock_events')
        .columns(['tank_id', 'occurred_at'])
        .execute();

    await db.schema
        .createTable('maintenance_events')
        .addColumn('id', 'bigint', col => col.unsigned().autoIncrement().primaryKey())
        .addColumn('tank_id', 'bigint', col => col.unsigned().notNull().references('tanks.id').onDelete('cascade'))
        .addColumn('occurred_at', 'datetime', col => col.notNull())
        .addColumn('kind', sql`enum('filter_clean','fertilize','plant','other')`, col => col.notNull())
        .addColumn('notes', 'text')
        .addColumn('created_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
        .execute();

    await db.schema
        .createIndex('idx_maintenance_events_tank_occurred')
        .on('maintenance_events')
        .columns(['tank_id', 'occurred_at'])
        .execute();
}

export async function down(db) {
    await db.schema.dropTable('maintenance_events').execute();
    await db.schema.dropTable('stock_events').execute();
    await db.schema.dropTable('water_changes').execute();
    await db.schema.dropTable('measurements').execute();
}
