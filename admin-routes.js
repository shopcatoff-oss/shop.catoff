const express = require('express');
const router = express.Router();
const db = require('./database');
const multer = require('multer');
const fs = require('fs');
const csv = require('csv-parser');
const path = require('path');

// Middleware to check if user is admin
const isAdmin = (req, res, next) => {
    if (!req.isAuthenticated()) {
        return res.status(401).json({ error: 'Please login first' });
    }
    if (req.user.is_admin !== 1) {
        return res.status(403).json({ error: 'Admin access required' });
    }
    next();
};

// ==================== DASHBOARD STATS ====================

router.get('/admin/stats', isAdmin, (req, res) => {
    const today = new Date().toISOString().split('T')[0];
    
    // Get total sales
    db.get(`SELECT COALESCE(SUM(total_amount), 0) as total_sales FROM orders WHERE status IN ('completed', 'shipped')`, (err, salesResult) => {
        if (err) return res.status(500).json({ error: err.message });
        
        // Get orders today
        db.get(`SELECT COUNT(*) as orders_today, COALESCE(SUM(total_amount), 0) as revenue_today FROM orders WHERE DATE(created_at) = ?`, [today], (err, todayResult) => {
            if (err) return res.status(500).json({ error: err.message });
            
            // Get total products
            db.get(`SELECT COUNT(*) as total_products FROM products`, (err, productsResult) => {
                if (err) return res.status(500).json({ error: err.message });
                
                // Get total users
                db.get(`SELECT COUNT(*) as total_users FROM users`, (err, usersResult) => {
                    if (err) return res.status(500).json({ error: err.message });
                    
                    // Get pending orders
                    db.get(`SELECT COUNT(*) as pending_orders FROM orders WHERE status = 'pending'`, (err, pendingResult) => {
                        if (err) return res.status(500).json({ error: err.message });
                        
                        // Get low stock products
                        db.all(`SELECT COUNT(*) as low_stock_count FROM products WHERE stock < 10 AND stock > 0`, (err, lowStockResult) => {
                            if (err) return res.status(500).json({ error: err.message });
                            
                            // Get last 7 days revenue
                            db.all(`
                                SELECT DATE(created_at) as date, COALESCE(SUM(total_amount), 0) as revenue, COUNT(*) as orders
                                FROM orders 
                                WHERE status IN ('completed', 'shipped')
                                AND created_at >= DATE('now', '-7 days')
                                GROUP BY DATE(created_at)
                                ORDER BY date ASC
                            `, (err, weeklyData) => {
                                if (err) return res.status(500).json({ error: err.message });
                                
                                res.json({
                                    total_sales: salesResult.total_sales || 0,
                                    orders_today: todayResult.orders_today || 0,
                                    revenue_today: todayResult.revenue_today || 0,
                                    total_products: productsResult.total_products || 0,
                                    total_users: usersResult.total_users || 0,
                                    pending_orders: pendingResult.pending_orders || 0,
                                    low_stock_count: lowStockResult.low_stock_count || 0,
                                    weekly_data: weeklyData
                                });
                            });
                        });
                    });
                });
            });
        });
    });
});

// ==================== INVENTORY MANAGEMENT ====================

// Get all products with stock info
router.get('/admin/inventory', isAdmin, (req, res) => {
    const { low_stock, search } = req.query;
    let query = 'SELECT * FROM products';
    let params = [];
    
    if (low_stock === 'true') {
        query += ' WHERE stock < 10 AND stock >= 0';
    }
    if (search) {
        query += (low_stock === 'true' ? ' AND' : ' WHERE');
        query += ' (name LIKE ? OR description LIKE ?)';
        params.push(`%${search}%`, `%${search}%`);
    }
    query += ' ORDER BY created_at DESC';
    
    db.all(query, params, (err, products) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(products);
    });
});

// Update product stock
router.patch('/admin/inventory/:id/stock', isAdmin, (req, res) => {
    const { stock } = req.body;
    if (stock === undefined || stock < 0) {
        return res.status(400).json({ error: 'Valid stock quantity required' });
    }
    
    db.run('UPDATE products SET stock = ? WHERE id = ?', [stock, req.params.id], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0) return res.status(404).json({ error: 'Product not found' });
        res.json({ message: 'Stock updated successfully', stock });
    });
});

// Bulk update stock
router.post('/admin/inventory/bulk-stock', isAdmin, (req, res) => {
    const { updates } = req.body;
    if (!updates || !Array.isArray(updates)) {
        return res.status(400).json({ error: 'Invalid updates format' });
    }
    
    const stmt = db.prepare('UPDATE products SET stock = ? WHERE id = ?');
    let success = 0;
    let errors = [];
    
    updates.forEach(update => {
        stmt.run([update.stock, update.id], (err) => {
            if (err) errors.push({ id: update.id, error: err.message });
            else success++;
        });
    });
    
    stmt.finalize();
    res.json({ message: `Updated ${success} products`, errors });
});

// ==================== ORDER MANAGEMENT ====================

// Get all orders with filters
router.get('/admin/orders', isAdmin, (req, res) => {
    const { status, search } = req.query;
    let query = `
        SELECT o.*, u.username, u.email 
        FROM orders o 
        JOIN users u ON o.user_id = u.id
    `;
    let params = [];
    
    if (status && status !== 'all') {
        query += ' WHERE o.status = ?';
        params.push(status);
    }
    
    if (search) {
        query += (params.length ? ' AND' : ' WHERE');
        query += ' (u.username LIKE ? OR u.email LIKE ? OR o.id LIKE ?)';
        params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    
    query += ' ORDER BY o.created_at DESC';
    
    db.all(query, params, (err, orders) => {
        if (err) return res.status(500).json({ error: err.message });
        
        if (!orders.length) {
            return res.json([]);
        }
        
        const orderIds = orders.map(order => order.id);
        const placeholders = orderIds.map(() => '?').join(',');
        
        db.all(
            `SELECT oi.*, COALESCE(p.name, 'Product unavailable') as name, p.image_url
             FROM order_items oi
             LEFT JOIN products p ON p.id = oi.product_id
             WHERE oi.order_id IN (${placeholders})`,
            orderIds,
            (itemsErr, items) => {
                if (itemsErr) return res.status(500).json({ error: itemsErr.message });
                
                const itemsByOrder = items.reduce((map, item) => {
                    if (!map[item.order_id]) map[item.order_id] = [];
                    map[item.order_id].push(item);
                    return map;
                }, {});
                
                res.json(orders.map(order => ({
                    ...order,
                    items: itemsByOrder[order.id] || []
                })));
            }
        );
    });
});

// Update order status and add tracking
router.patch('/admin/orders/:id', isAdmin, (req, res) => {
    const { status, tracking_number } = req.body;
    const updates = [];
    const params = [];
    
    if (status) {
        updates.push('status = ?');
        params.push(status);
    }
    if (tracking_number !== undefined) {
        updates.push('tracking_number = ?');
        params.push(tracking_number);
    }
    if (status === 'shipped' && !req.body.shipped_at) {
        updates.push('shipped_at = CURRENT_TIMESTAMP');
    }
    
    if (updates.length === 0) {
        return res.status(400).json({ error: 'No updates provided' });
    }
    
    params.push(req.params.id);
    db.run(`UPDATE orders SET ${updates.join(', ')} WHERE id = ?`, params, function(err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0) return res.status(404).json({ error: 'Order not found' });
        
        res.json({ message: 'Order updated successfully' });
    });
});

// ==================== BULK CSV UPLOAD ====================

// Configure multer for CSV upload
const csvUpload = multer({
    storage: multer.diskStorage({
        destination: (req, file, cb) => cb(null, 'public/uploads/'),
        filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
    }),
    fileFilter: (req, file, cb) => {
        if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) {
            cb(null, true);
        } else {
            cb(new Error('Only CSV files are allowed'));
        }
    }
});

// Bulk upload products via CSV
router.post('/admin/inventory/bulk-upload', isAdmin, csvUpload.single('csv'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'Please upload a CSV file' });
    }
    
    const results = [];
    const errors = [];
    let successCount = 0;
    
    fs.createReadStream(req.file.path)
        .pipe(csv())
        .on('data', (data) => {
            const name = data.name || data.Name;
            const price = parseFloat(data.price || data.Price);
            const stock = parseInt(data.stock || data.Stock || 0);
            const category = data.category || data.Category || 'Men';
            const size = data.size || data.Size || 'M';
            const description = data.description || data.Description || '';
            const image_url = data.image_url || data.Image_url || data.ImageUrl || '/uploads/default-product.jpg';
            
            if (!name || isNaN(price)) {
                errors.push({ row: data, error: 'Missing name or invalid price' });
                return;
            }
            
            results.push({ name, description, price, category, size, stock, image_url });
        })
        .on('end', () => {
            const stmt = db.prepare(`
                INSERT INTO products (name, description, price, category, size, stock, image_url)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `);
            
            results.forEach(product => {
                stmt.run([product.name, product.description, product.price, product.category, product.size, product.stock, product.image_url], (err) => {
                    if (err) {
                        errors.push({ product: product.name, error: err.message });
                    } else {
                        successCount++;
                    }
                });
            });
            
            stmt.finalize();
            
            fs.unlink(req.file.path, () => {});
            
            res.json({
                message: `Upload complete!`,
                success: successCount,
                errors: errors
            });
        })
        .on('error', (err) => {
            res.status(500).json({ error: 'Error processing CSV: ' + err.message });
        });
});

// Download CSV template
router.get('/admin/inventory/csv-template', isAdmin, (req, res) => {
    const template = `name,description,price,category,size,stock,image_url
Men's Classic Tee,Soft cotton t-shirt,29.99,Men,M,50,/uploads/default.jpg
Women's Graphic Hoodie,Cozy oversized hoodie,59.99,Women,L,30,/uploads/default.jpg
Cap,Adjustable baseball cap,19.99,Accessories,One Size,100,/uploads/default.jpg`;
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=product-template.csv');
    res.send(template);
});

// ==================== REVENUE CHARTS DATA ====================

router.get('/admin/revenue-data', isAdmin, (req, res) => {
    const { period } = req.query;
    let groupBy;
    
    switch(period) {
        case 'month':
            groupBy = "strftime('%Y-%m', created_at)";
            break;
        case 'year':
            groupBy = "strftime('%Y', created_at)";
            break;
        default:
            groupBy = "DATE(created_at)";
    }
    
    db.all(`
        SELECT ${groupBy} as date, 
               COUNT(*) as orders, 
               COALESCE(SUM(total_amount), 0) as revenue
        FROM orders 
        WHERE status IN ('completed', 'shipped')
        GROUP BY ${groupBy}
        ORDER BY date DESC
        LIMIT 30
    `, (err, data) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(data.reverse());
    });
});

module.exports = router;