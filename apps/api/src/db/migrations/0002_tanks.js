import { sql } from 'kysely';

export async function up(db) {
    await db.schema
        .createTable('tanks')
        .addColumn('id', 'bigint', col => col.unsigned().autoIncrement().primaryKey())
        .addColumn('owner_user_id', 'bigint', col => col.unsigned().references('users.id').onDelete('cascade'))
        .addColumn('owner_org_id', 'bigint', col => col.unsigned().references('organizations.id').onDelete('cascade'))
        .addColumn('name', 'varchar(80)', col => col.notNull())
        .addColumn('profile', sql`enum('freshwater','saltwater','brackish','custom')`, col => col.notNull().defaultTo('freshwater'))
        .addColumn('volume_l', sql`decimal(10,2)`)
        .addColumn('length_cm', sql`decimal(10,2)`)
        .addColumn('width_cm', sql`decimal(10,2)`)
        .addColumn('height_cm', sql`decimal(10,2)`)
        .addColumn('substrate_l', sql`decimal(10,2)`)
        .addColumn('hardscape_l', sql`decimal(10,2)`)
        .addColumn('setup_date', 'date')
        .addColumn('notes', 'text')
        .addColumn('archived_at', 'timestamp')
        .addColumn('created_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
        .addColumn('updated_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`))
        // Genau einer der beiden Owner-Felder muss gesetzt sein
        .addCheckConstraint(
            'ck_tanks_owner',
            sql`(owner_user_id IS NOT NULL AND owner_org_id IS NULL) OR (owner_user_id IS NULL AND owner_org_id IS NOT NULL)`
        )
        .execute();

    await db.schema.createIndex('idx_tanks_owner_user').on('tanks').column('owner_user_id').execute();
    await db.schema.createIndex('idx_tanks_owner_org').on('tanks').column('owner_org_id').execute();

    await db.schema
        .createTable('tank_ideals')
        .addColumn('id', 'bigint', col => col.unsigned().autoIncrement().primaryKey())
        .addColumn('tank_id', 'bigint', col => col.unsigned().notNull().references('tanks.id').onDelete('cascade'))
        .addColumn('param', 'varchar(20)', col => col.notNull())
        .addColumn('min_val', sql`decimal(10,4)`, col => col.notNull())
        .addColumn('max_val', sql`decimal(10,4)`, col => col.notNull())
        .addUniqueConstraint('uq_tank_param', ['tank_id', 'param'])
        .execute();

    await db.schema
        .createTable('tank_settings')
        .addColumn('tank_id', 'bigint', col => col.unsigned().primaryKey().references('tanks.id').onDelete('cascade'))
        .addColumn('wc_interval_days', 'integer', col => col.notNull().defaultTo(7))
        .addColumn('wc_target_pct', 'integer', col => col.notNull().defaultTo(30))
        .addColumn('updated_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`))
        .execute();
}

export async function down(db) {
    await db.schema.dropTable('tank_settings').execute();
    await db.schema.dropTable('tank_ideals').execute();
    await db.schema.dropTable('tanks').execute();
}
