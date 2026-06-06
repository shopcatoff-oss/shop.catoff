const { Pool } = require('pg');

let db;

// Check if DATABASE_URL exists (Vercel should have this)
console.log('DATABASE_URL exists:', !!process.env.DATABASE_URL);

if (process.env.DATABASE_URL) {
    console.log('🗄️ Using PostgreSQL on Vercel');
    
    const pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: { rejectUnauthorized: false },
        max: 1,
        idleTimeoutMillis: 0,
        connectionTimeoutMillis: 5000
    });
    
    // Test connection immediately
    pool.query('SELECT NOW()', (err, res) => {
        if (err) {
            console.error('❌ Database connection error:', err.message);
        } else {
            console.log('✅ PostgreSQL connected successfully');
        }
    });
    
    db = {
        get: (sql, params) => pool.query(sql, params).then(res => res.rows[0]).catch(err => { console.error(err); return null; }),
        all: (sql, params) => pool.query(sql, params).then(res => res.rows).catch(err => { console.error(err); return []; }),
        run: (sql, params) => pool.query(sql, params).catch(err => { console.error(err); throw err; }),
        serialize: (callback) => { if (callback) callback(); }
    };
} else {
    console.log('⚠️ No DATABASE_URL, using SQLite (development only)');
    const sqlite3 = require('sqlite3').verbose();
    const path = require('path');
    const sqliteDb = new sqlite3.Database(path.join(__dirname, 'catoff.db'));
    db = sqliteDb;
}

module.exports = db;
