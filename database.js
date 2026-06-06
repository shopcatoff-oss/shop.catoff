const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

// IMPORTANT: Use environment variable for Render deployment
// Render will set DATABASE_PATH to /data/catoff.db
// Local development will use catoff.db in the project folder
const dbPath = process.env.DATABASE_PATH || path.join(__dirname, 'catoff.db');

// Ensure the directory exists for the database file (important for Render)
const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
    console.log(`📁 Created database directory: ${dbDir}`);
}

const db = new sqlite3.Database(dbPath);
console.log(`🗄️ Connected to database at: ${dbPath}`);

db.serialize(() => {
    // Users table
    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        google_id TEXT UNIQUE,
        username TEXT,
        email TEXT UNIQUE,
        is_admin INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Products table (with stock column for inventory)
    db.run(`CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        description TEXT,
        price REAL,
        category TEXT DEFAULT 'Men',
        size TEXT DEFAULT 'M',
        stock INTEGER DEFAULT 0,
        image_url TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Cart table
    db.run(`CREATE TABLE IF NOT EXISTS cart (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        product_id INTEGER,
        quantity INTEGER DEFAULT 1,
        size TEXT,
        added_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Wishlist table
    db.run(`CREATE TABLE IF NOT EXISTS wishlist (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        product_id INTEGER,
        added_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Orders table (with tracking columns for admin)
    db.run(`CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        total_amount REAL,
        status TEXT DEFAULT 'pending',
        shipping_address TEXT,
        payment_method TEXT DEFAULT 'upi',
        payment_status TEXT DEFAULT 'paid',
        tracking_number TEXT,
        shipped_at DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Add missing columns to orders table if they don't exist
    db.all(`PRAGMA table_info(orders)`, (err, columns) => {
        if (err) return console.error('Could not inspect orders table:', err.message);
        const names = columns.map(column => column.name);
        
        if (!names.includes('payment_method')) {
            db.run(`ALTER TABLE orders ADD COLUMN payment_method TEXT DEFAULT 'upi'`);
            console.log('✅ Added payment_method column');
        }
        if (!names.includes('payment_status')) {
            db.run(`ALTER TABLE orders ADD COLUMN payment_status TEXT DEFAULT 'paid'`);
            console.log('✅ Added payment_status column');
        }
        if (!names.includes('tracking_number')) {
            db.run(`ALTER TABLE orders ADD COLUMN tracking_number TEXT`);
            console.log('✅ Added tracking_number column');
        }
        if (!names.includes('shipped_at')) {
            db.run(`ALTER TABLE orders ADD COLUMN shipped_at DATETIME`);
            console.log('✅ Added shipped_at column');
        }
    });

    // Order items table
    db.run(`CREATE TABLE IF NOT EXISTS order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER,
        product_id INTEGER,
        quantity INTEGER,
        price REAL,
        size TEXT
    )`);

    // Reviews table
    db.run(`CREATE TABLE IF NOT EXISTS reviews (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER,
        user_id INTEGER,
        rating INTEGER,
        comment TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    console.log('✅ Database tables ready');
});

module.exports = db;