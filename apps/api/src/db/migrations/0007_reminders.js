import { sql } from 'kysely';

export async function up(db) {
    // Web-Push-Endpoints (eines pro Browser/Gerät). Pro User können
    // mehrere Subscriptions existieren – jede bekommt jeden Push.
    await db.schema
        .createTable('push_subscriptions')
        .addColumn('id', 'bigint', col => col.unsigned().autoIncrement().primaryKey())
        .addColumn('user_id', 'bigint', col => col.unsigned().notNull().references('users.id').onDelete('cascade'))
        .addColumn('endpoint', 'text', col => col.notNull())
        .addColumn('endpoint_hash', 'varchar(64)', col => col.notNull())
        .addColumn('p256dh', 'varchar(255)', col => col.notNull())
        .addColumn('auth', 'varchar(64)', col => col.notNull())
        .addColumn('user_agent', 'varchar(255)')
        .addColumn('last_seen_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
        .addColumn('created_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
        .addUniqueConstraint('uq_push_user_endpoint', ['user_id', 'endpoint_hash'])
        .execute();

    // Wartungs-Reminders. Schedule wird als JSON gespeichert
    // (rule, intervalDays, weekday, time). next_fire_at ist die
    // pre-berechnete nächste Auslösung – der Cron-Job picked alle
    // active=1 mit next_fire_at <= NOW().
    await db.schema
        .createTable('reminders')
        .addColumn('id', 'bigint', col => col.unsigned().autoIncrement().primaryKey())
        .addColumn('user_id', 'bigint', col => col.unsigned().notNull().references('users.id').onDelete('cascade'))
        .addColumn('tank_id', 'bigint', col => col.unsigned().references('tanks.id').onDelete('cascade'))
        .addColumn('kind', sql`enum('water_change','test','filter_clean','fertilize','custom')`, col => col.notNull())
        .addColumn('label', 'varchar(120)', col => col.notNull())
        .addColumn('schedule_json', 'json', col => col.notNull())
        .addColumn('next_fire_at', 'datetime', col => col.notNull())
        .addColumn('last_fired_at', 'datetime')
        .addColumn('active', 'boolean', col => col.notNull().defaultTo(true))
        .addColumn('created_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
        .addColumn('updated_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`))
        .execute();

    await db.schema
        .createIndex('idx_reminders_due')
        .on('reminders')
        .columns(['active', 'next_fire_at'])
        .execute();

    // Auto-Alerts auf Messwerten. Beim POST /measurements wird die
    // Auswertung getriggert: above/below mit threshold (Single-Wert)
    // ODER trend_up/trend_down mit window_n (mind. n Messungen
    // monoton in dieselbe Richtung).
    await db.schema
        .createTable('alert_rules')
        .addColumn('id', 'bigint', col => col.unsigned().autoIncrement().primaryKey())
        .addColumn('tank_id', 'bigint', col => col.unsigned().notNull().references('tanks.id').onDelete('cascade'))
        .addColumn('param', 'varchar(20)', col => col.notNull())
        .addColumn('condition', sql`enum('above','below','trend_up','trend_down')`, col => col.notNull())
        .addColumn('threshold', sql`decimal(10,4)`)
        .addColumn('window_n', 'integer', col => col.unsigned().defaultTo(3))
        .addColumn('cooldown_minutes', 'integer', col => col.unsigned().notNull().defaultTo(360))
        .addColumn('last_triggered_at', 'datetime')
        .addColumn('active', 'boolean', col => col.notNull().defaultTo(true))
        .addColumn('created_at', 'timestamp', col => col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`))
        .execute();

    await db.schema
        .createIndex('idx_alert_rules_tank')
        .on('alert_rules')
        .columns(['tank_id', 'active'])
        .execute();
}

export async function down(db) {
    await db.schema.dropTable('alert_rules').execute();
    await db.schema.dropTable('reminders').execute();
    await db.schema.dropTable('push_subscriptions').execute();
}
