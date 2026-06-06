const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'catoff.db');
const db = new sqlite3.Database(dbPath);

console.log('Updating database schema...');

db.serialize(() => {
    // Add stock column to products table
    db.run(`ALTER TABLE products ADD COLUMN stock INTEGER DEFAULT 0`, (err) => {
        if (err && !err.message.includes('duplicate column')) {
            console.log('Note:', err.message);
        } else if (!err) {
            console.log('✅ stock column added to products');
        } else {
            console.log('ℹ️ stock column already exists');
        }
    });
    
    // Add tracking_number to orders table
    db.run(`ALTER TABLE orders ADD COLUMN tracking_number TEXT`, (err) => {
        if (err && !err.message.includes('duplicate column')) {
            console.log('Note:', err.message);
        } else if (!err) {
            console.log('✅ tracking_number column added to orders');
        } else {
            console.log('ℹ️ tracking_number column already exists');
        }
    });
    
    // Add shipped_at to orders table
    db.run(`ALTER TABLE orders ADD COLUMN shipped_at DATETIME`, (err) => {
        if (err && !err.message.includes('duplicate column')) {
            console.log('Note:', err.message);
        } else if (!err) {
            console.log('✅ shipped_at column added to orders');
        } else {
            console.log('ℹ️ shipped_at column already exists');
        }
    });
    
    // Update existing products with default stock if NULL
    db.run(`UPDATE products SET stock = 50 WHERE stock IS NULL`, (err) => {
        if (!err) console.log('✅ Updated existing products with default stock');
    });
    
    console.log('\n📋 Database update complete!');
    console.log('Added columns: stock, tracking_number, shipped_at');
});

setTimeout(() => {
    db.close();
    console.log('\n✅ Ready to deploy! Run: node server.js');
}, 500);