const sqlite3 = require('sqlite3').verbose();
const fs = require('fs');

// Delete old database if exists
if (fs.existsSync('./catoff.db')) {
    fs.unlinkSync('./catoff.db');
    console.log('Deleted old database');
}

const db = new sqlite3.Database('./catoff.db');

console.log('Creating fresh database...');

db.serialize(function() {
    // Products table
    db.run(`CREATE TABLE products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        description TEXT,
        price REAL,
        category TEXT DEFAULT 'Men',
        size TEXT DEFAULT 'M',
        image_url TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);
    
    // Users table
    db.run(`CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        google_id TEXT UNIQUE,
        username TEXT,
        email TEXT UNIQUE,
        is_admin INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);
    
    // Cart table
    db.run(`CREATE TABLE cart (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        product_id INTEGER,
        quantity INTEGER DEFAULT 1,
        size TEXT,
        added_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);
    
    // Wishlist table
    db.run(`CREATE TABLE wishlist (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        product_id INTEGER,
        added_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);
    
    // Orders table
    db.run(`CREATE TABLE orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        total_amount REAL,
        status TEXT DEFAULT 'pending',
        shipping_address TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);
    
    // Order items table
    db.run(`CREATE TABLE order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER,
        product_id INTEGER,
        quantity INTEGER,
        price REAL,
        size TEXT
    )`);
    
    // Reviews table
    db.run(`CREATE TABLE reviews (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER,
        user_id INTEGER,
        rating INTEGER,
        comment TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);
    
    console.log('✅ All tables created successfully!');
    console.log('Tables: products, users, cart, wishlist, orders, order_items, reviews');
});

db.close();
console.log('Database created: catoff.db');