import { createPool } from 'mysql2';
import { Kysely, MysqlDialect } from 'kysely';
import { config } from '../config.js';

let _db = null;
let _pool = null;

export function getDb() {
    if (_db) return _db;

    _pool = createPool({
        host: config.DB_HOST,
        port: config.DB_PORT,
        user: config.DB_USER,
        password: config.DB_PASSWORD,
        database: config.DB_NAME,
        connectionLimit: config.DB_POOL_MAX,
        dateStrings: false,
        timezone: 'Z',
        supportBigNumbers: true,
        bigNumberStrings: false
    });

    _db = new Kysely({
        dialect: new MysqlDialect({ pool: _pool })
    });

    return _db;
}

export async function closeDb() {
    if (_db) {
        await _db.destroy();
        _db = null;
        _pool = null;
    }
}
