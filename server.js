require('dotenv').config();

const express = require('express');
const multer = require('multer');
const path = require('path');
const cors = require('cors');
const session = require('express-session');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const nodemailer = require('nodemailer');
const db = require('./database');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Admin email - the store owner
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'shop.catoff@gmail.com';

// Google OAuth credentials
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;

// Email config
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));
app.use('/uploads', express.static('public/uploads'));
app.use(session({
    secret: process.env.SESSION_SECRET || 'catoff_session_secret',
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false }
}));
app.use(passport.initialize());
app.use(passport.session());

// Ensure uploads directory exists
if (!fs.existsSync('public/uploads')) {
    fs.mkdirSync('public/uploads', { recursive: true });
}

// Multer config
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, 'public/uploads/'),
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

// Email functions
function sendWelcomeEmail(customerEmail, customerName) {
    const mailOptions = {
        from: 'CatOff <shop.catoff@gmail.com>',
        to: customerEmail,
        subject: 'Welcome to CatOff! 🐱',
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px;">
                <h1 style="color: #d4af37;">🐱 Welcome to CatOff, ${customerName}!</h1>
                <p>Thank you for joining CatOff. Start exploring our latest drops!</p>
                <a href="http://localhost:3000" style="background: #d4af37; color: #0a0a0a; padding: 10px 20px; text-decoration: none; border-radius: 30px;">Shop Now →</a>
                <hr>
                <p style="color: #888;">CatOff - Minimal. Bold. Unforgettable.</p>
            </div>
        `
    };
    transporter.sendMail(mailOptions, (err) => {
        if (err) console.log('Welcome email error:', err);
        else console.log('✅ Welcome email sent to:', customerEmail);
    });
}

function sendOrderEmail(customerEmail, orderId, items, total) {
    let itemsHtml = '';
    items.forEach(item => {
        itemsHtml += `<tr><td>${item.name}</td><td>${item.quantity}</td><td>₹${item.price}</td><td>₹${item.price * item.quantity}</td></tr>`;
    });
    const mailOptions = {
        from: 'CatOff <shop.catoff@gmail.com>',
        to: customerEmail,
        subject: `Order Confirmation #${orderId} - CatOff`,
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px;">
                <h1 style="color: #d4af37;">🐱 Order Confirmed!</h1>
                <p>Thank you for your order!</p>
                <h3>Order #${orderId}</h3>
                <table border="1" cellpadding="10"><tr><th>Product</th><th>Qty</th><th>Price</th><th>Total</th></tr>${itemsHtml}<tr><td colspan="3"><strong>Total</strong></td><td><strong>₹${total}</strong></td></tr></table>
                <p>We'll notify you when your order ships!</p>
                <hr>
                <p style="color: #888;">CatOff - Minimal. Bold. Unforgettable.</p>
            </div>
        `
    };
    transporter.sendMail(mailOptions, (err) => {
        if (err) console.log('Order email error:', err);
        else console.log('✅ Order confirmation sent to:', customerEmail);
    });
}

// Passport Google Strategy
passport.use(new GoogleStrategy({
    clientID: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
    callbackURL: 'http://localhost:3000/auth/google/callback',
    prompt: 'select_account'
}, async (accessToken, refreshToken, profile, done) => {
    const email = profile.emails[0].value;
    const isAdmin = (email === ADMIN_EMAIL);
    
    db.get('SELECT * FROM users WHERE google_id = ?', [profile.id], (err, user) => {
        if (err) return done(err);
        if (user) return done(null, user);
        
        db.run('INSERT INTO users (google_id, username, email, is_admin) VALUES (?, ?, ?, ?)',
            [profile.id, profile.displayName, email, isAdmin ? 1 : 0],
            function(err) {
                if (err) return done(err);
                db.get('SELECT * FROM users WHERE id = ?', [this.lastID], (err, newUser) => {
                    sendWelcomeEmail(email, profile.displayName);
                    return done(null, newUser);
                });
            });
    });
}));

passport.serializeUser((user, done) => done(null, user.id));
passport.deserializeUser((id, done) => db.get('SELECT * FROM users WHERE id = ?', [id], (err, user) => done(err, user)));

// Auth Routes
app.get('/auth/google', passport.authenticate('google', { scope: ['profile', 'email'], prompt: 'select_account' }));
app.get('/auth/google/callback', passport.authenticate('google', { failureRedirect: '/' }), (req, res) => res.redirect('/'));
app.get('/api/current-user', (req, res) => {
    if (req.isAuthenticated()) {
        res.json({ id: req.user.id, username: req.user.username, email: req.user.email, isAdmin: req.user.is_admin === 1 });
    } else {
        res.json(null);
    }
});
app.get('/api/logout', (req, res) => { req.logout(() => res.json({ message: 'Logged out' })); });

// Products
app.get('/api/products', (req, res) => {
    const { category, search } = req.query;
    let query = 'SELECT * FROM products';
    let params = [];
    if (category && category !== 'all') { query += ' WHERE category = ?'; params.push(category); }
    if (search) { query += params.length ? ' AND' : ' WHERE'; query += ' (name LIKE ? OR description LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
    query += ' ORDER BY created_at DESC';
    db.all(query, params, (err, products) => err ? res.status(500).json({ error: err.message }) : res.json(products));
});

app.get('/api/products/:id', (req, res) => db.get('SELECT * FROM products WHERE id = ?', [req.params.id], (err, product) => err ? res.status(500).json({ error: err.message }) : res.json(product)));

app.post('/api/products', upload.single('image'), (req, res) => {
    if (!req.isAuthenticated() || req.user.is_admin !== 1) return res.status(403).json({ error: 'Admin only' });
    const { name, description, price, category, size } = req.body;
    const image_url = req.file ? `/uploads/${req.file.filename}` : null;
    if (!name || !price || !image_url) return res.status(400).json({ error: 'Name, price, and image are required' });
    db.run('INSERT INTO products (name, description, price, category, size, image_url) VALUES (?, ?, ?, ?, ?, ?)',
        [name, description, parseFloat(price), category, size, image_url],
        function(err) { err ? res.status(500).json({ error: err.message }) : res.json({ id: this.lastID }); });
});

app.delete('/api/products/:id', (req, res) => {
    if (!req.isAuthenticated() || req.user.is_admin !== 1) return res.status(403).json({ error: 'Admin only' });
    db.get('SELECT image_url FROM products WHERE id = ?', [req.params.id], (err, product) => {
        if (err || !product) return res.status(404).json({ error: 'Product not found' });
        if (product.image_url) fs.unlink(path.join(__dirname, 'public', product.image_url), () => {});
        db.run('DELETE FROM products WHERE id = ?', [req.params.id], (err) => err ? res.status(500).json({ error: err.message }) : res.json({ message: 'Product deleted' }));
    });
});

// Cart
app.get('/api/cart', (req, res) => {
    if (!req.isAuthenticated()) return res.json([]);
    db.all('SELECT c.*, p.name, p.price, p.image_url FROM cart c JOIN products p ON c.product_id = p.id WHERE c.user_id = ?', [req.user.id], (err, cart) => err ? res.status(500).json({ error: err.message }) : res.json(cart));
});

app.post('/api/cart', (req, res) => {
    if (!req.isAuthenticated()) return res.status(401).json({ error: 'Login required' });
    const { product_id, quantity, size } = req.body;
    db.get('SELECT * FROM cart WHERE user_id = ? AND product_id = ?', [req.user.id, product_id], (err, existing) => {
        if (existing) {
            db.run('UPDATE cart SET quantity = quantity + ? WHERE id = ?', [quantity || 1, existing.id], (err) => err ? res.status(500).json({ error: err.message }) : res.json({ message: 'Cart updated' }));
        } else {
            db.run('INSERT INTO cart (user_id, product_id, quantity, size) VALUES (?, ?, ?, ?)', [req.user.id, product_id, quantity || 1, size], (err) => err ? res.status(500).json({ error: err.message }) : res.json({ message: 'Added to cart' }));
        }
    });
});

app.delete('/api/cart/:id', (req, res) => {
    if (!req.isAuthenticated()) return res.status(401).json({ error: 'Login required' });
    db.run('DELETE FROM cart WHERE id = ? AND user_id = ?', [req.params.id, req.user.id], (err) => err ? res.status(500).json({ error: err.message }) : res.json({ message: 'Removed from cart' }));
});

// Wishlist
app.get('/api/wishlist', (req, res) => {
    if (!req.isAuthenticated()) return res.json([]);
    db.all('SELECT w.*, p.name, p.price, p.image_url FROM wishlist w JOIN products p ON w.product_id = p.id WHERE w.user_id = ?', [req.user.id], (err, wishlist) => err ? res.status(500).json({ error: err.message }) : res.json(wishlist));
});

app.post('/api/wishlist', (req, res) => {
    if (!req.isAuthenticated()) return res.status(401).json({ error: 'Login required' });
    const { product_id } = req.body;
    db.run('INSERT OR IGNORE INTO wishlist (user_id, product_id) VALUES (?, ?)', [req.user.id, product_id], (err) => err ? res.status(500).json({ error: err.message }) : res.json({ message: 'Added to wishlist' }));
});

app.delete('/api/wishlist/:product_id', (req, res) => {
    if (!req.isAuthenticated()) return res.status(401).json({ error: 'Login required' });
    db.run('DELETE FROM wishlist WHERE user_id = ? AND product_id = ?', [req.user.id, req.params.product_id], (err) => err ? res.status(500).json({ error: err.message }) : res.json({ message: 'Removed from wishlist' }));
});

// Orders
app.post('/api/orders', (req, res) => {
    if (!req.isAuthenticated()) return res.status(401).json({ error: 'Login required' });
    const { shipping_address, cart_items, payment_method } = req.body;
    const allowedPaymentMethods = ['upi', 'card', 'netbanking'];
    if (!allowedPaymentMethods.includes(payment_method)) return res.status(400).json({ error: 'Please select a valid online payment method' });
    let total = 0;
    cart_items.forEach(item => total += item.price * item.quantity);
    db.run('INSERT INTO orders (user_id, total_amount, shipping_address, payment_method, payment_status) VALUES (?, ?, ?, ?, ?)', [req.user.id, total, shipping_address, payment_method, 'paid'], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        const orderId = this.lastID;
        cart_items.forEach(item => db.run('INSERT INTO order_items (order_id, product_id, quantity, price, size) VALUES (?, ?, ?, ?, ?)', [orderId, item.product_id, item.quantity, item.price, item.size]));
        db.run('DELETE FROM cart WHERE user_id = ?', [req.user.id]);
        sendOrderEmail(req.user.email, orderId, cart_items, total);
        res.json({ orderId, message: 'Order placed successfully!' });
    });
});

app.get('/api/orders', (req, res) => {
    if (!req.isAuthenticated()) return res.json([]);
    db.all('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC', [req.user.id], (err, orders) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!orders.length) return res.json([]);

        const orderIds = orders.map(order => order.id);
        const placeholders = orderIds.map(() => '?').join(',');
        db.all(
            `SELECT oi.*, COALESCE(p.name, 'Product unavailable') AS name, p.image_url
             FROM order_items oi
             LEFT JOIN products p ON p.id = oi.product_id
             WHERE oi.order_id IN (${placeholders})
             ORDER BY oi.id ASC`,
            orderIds,
            (itemsErr, items) => {
                if (itemsErr) return res.status(500).json({ error: itemsErr.message });
                const itemsByOrder = items.reduce((map, item) => {
                    if (!map[item.order_id]) map[item.order_id] = [];
                    map[item.order_id].push(item);
                    return map;
                }, {});
                res.json(orders.map(order => ({ ...order, items: itemsByOrder[order.id] || [] })));
            }
        );
    });
});

app.patch('/api/orders/:id/cancel', (req, res) => {
    if (!req.isAuthenticated()) return res.status(401).json({ error: 'Login required' });
    db.get('SELECT * FROM orders WHERE id = ? AND user_id = ?', [req.params.id, req.user.id], (err, order) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!order) return res.status(404).json({ error: 'Order not found' });
        if (order.status !== 'pending') return res.status(400).json({ error: 'Only pending orders can be cancelled' });

        db.run(
            `UPDATE orders
             SET status = 'cancelled', payment_status = 'refund_pending'
             WHERE id = ? AND user_id = ?`,
            [req.params.id, req.user.id],
            (updateErr) => updateErr
                ? res.status(500).json({ error: updateErr.message })
                : res.json({ message: 'Order cancelled. Refund is pending.' })
        );
    });
});

// Reviews
app.get('/api/products/:id/reviews', (req, res) => {
    db.all('SELECT r.*, u.username FROM reviews r JOIN users u ON r.user_id = u.id WHERE r.product_id = ? ORDER BY r.created_at DESC', [req.params.id], (err, reviews) => err ? res.status(500).json({ error: err.message }) : res.json(reviews));
});

app.post('/api/reviews', (req, res) => {
    if (!req.isAuthenticated()) return res.status(401).json({ error: 'Login required' });
    const { product_id, rating, comment } = req.body;
    db.run('INSERT INTO reviews (product_id, user_id, rating, comment) VALUES (?, ?, ?, ?)', [product_id, req.user.id, rating, comment], (err) => err ? res.status(500).json({ error: err.message }) : res.json({ message: 'Review added' }));
});

app.listen(PORT, () => {
    console.log(`🐱 CatOff server running at http://localhost:${PORT}`);
    console.log(`Admin email: ${ADMIN_EMAIL}`);
    console.log(`Store email: shop.catoff@gmail.com`);
});
