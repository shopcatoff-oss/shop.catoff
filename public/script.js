let currentUser = null;
let isAdmin = false;
let currentCategory = 'all';
let searchQuery = '';
let editingProductId = null;
let currentDetailProduct = null;
let detailQuantity = 1;
let allProducts = [];
let guestCart = readStorage('catoff_guest_cart', []);
let guestWishlist = readStorage('catoff_guest_wishlist', []);

const money = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const productFallback = 'https://placehold.co/600x750/eef2f5/64717f?text=CatOff';

const productsGrid = document.getElementById('productsGrid');
const resultCount = document.getElementById('resultCount');
const catalogTitle = document.getElementById('catalogTitle');
const floatingAddBtn = document.getElementById('floatingAddBtn');
const productModal = document.getElementById('productModal');
const productForm = document.getElementById('productForm');
const cartModal = document.getElementById('cartModal');
const wishlistModal = document.getElementById('wishlistModal');
const loginModal = document.getElementById('loginModal');
const productDetailModal = document.getElementById('productDetailModal');
const ordersModal = document.getElementById('ordersModal');
const sizeGuideModal = document.getElementById('sizeGuideModal');
const userInfoTop = document.getElementById('userInfo');
const cartIcon = document.getElementById('cartIcon');
const wishlistIcon = document.getElementById('wishlistIcon');
const searchForm = document.getElementById('searchForm');
const searchInput = document.getElementById('searchInput');
const searchCategory = document.getElementById('searchCategory');
const sortSelect = document.getElementById('sortSelect');
const maxPrice = document.getElementById('maxPrice');
const maxPriceValue = document.getElementById('maxPriceValue');
const categoryBtns = document.querySelectorAll('.category-btn');

function readStorage(key, fallback) {
    try {
        return JSON.parse(localStorage.getItem(key)) || fallback;
    } catch (_) {
        return fallback;
    }
}

function writeStorage(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
}

function showToast(message, type = 'info') {
    let container = document.querySelector('.toast-container');
    if (!container) {
        container = document.createElement('div');
        container.className = 'toast-container';
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3200);
}

function escapeHtml(value) {
    return String(value || '').replace(/[&<>"']/g, (char) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    }[char]));
}

function formatPrice(value) {
    return money.format(Number(value || 0));
}

function setModal(modal, open) {
    if (!modal) return;
    modal.style.display = open ? 'flex' : 'none';
    document.body.style.overflow = open ? 'hidden' : '';
}

function updateUserDisplay() {
    if (currentUser) {
        const firstName = String(currentUser.username || 'there').split(' ')[0];
        userInfoTop.textContent = `Hello, ${firstName}`;
        floatingAddBtn.style.display = isAdmin ? 'block' : 'none';
    } else {
        userInfoTop.textContent = 'Sign in';
        floatingAddBtn.style.display = 'none';
    }
}

async function loadCurrentUser() {
    try {
        const res = await fetch('/api/current-user');
        currentUser = await res.json();
        isAdmin = Boolean(currentUser && currentUser.isAdmin);
    } catch (err) {
        currentUser = null;
        isAdmin = false;
    }

    updateUserDisplay();
    await loadProducts();
    refreshCounts();
}

async function loadProducts() {
    productsGrid.innerHTML = '<div class="loading-card">Loading products...</div>';
    try {
        const res = await fetch('/api/products');
        if (!res.ok) throw new Error('Product request failed');
        allProducts = await res.json();
        renderProducts();
    } catch (err) {
        productsGrid.innerHTML = '<div class="empty-state">Products could not load. Start the server again and refresh CatOff.</div>';
        resultCount.textContent = 'Unavailable';
    }
}

function filteredProducts() {
    const query = searchQuery.trim().toLowerCase();
    const priceLimit = Number(maxPrice.value || 10000);
    let products = allProducts.filter((product) => {
        const categoryMatch = currentCategory === 'all' || product.category === currentCategory;
        const searchMatch = !query || `${product.name} ${product.description} ${product.category}`.toLowerCase().includes(query);
        const priceMatch = Number(product.price || 0) <= priceLimit;
        return categoryMatch && searchMatch && priceMatch;
    });

    switch (sortSelect.value) {
        case 'price-low':
            products.sort((a, b) => Number(a.price) - Number(b.price));
            break;
        case 'price-high':
            products.sort((a, b) => Number(b.price) - Number(a.price));
            break;
        case 'name':
            products.sort((a, b) => String(a.name).localeCompare(String(b.name)));
            break;
        default:
            products.sort((a, b) => Number(b.id) - Number(a.id));
    }

    return products;
}

function renderProducts() {
    const products = filteredProducts();
    const title = currentCategory === 'all' ? 'All products' : `${currentCategory} products`;
    catalogTitle.textContent = searchQuery ? `Results for "${searchQuery}"` : title;
    resultCount.textContent = `${products.length} item${products.length === 1 ? '' : 's'}`;
    maxPriceValue.textContent = `Up to ₹${formatPrice(maxPrice.value)}`;

    categoryBtns.forEach((btn) => btn.classList.toggle('active', btn.dataset.category === currentCategory));

    if (!products.length) {
        productsGrid.innerHTML = `
            <div class="empty-state">
                <div>
                    <h3>No products found</h3>
                    <p>Try a different search, category, or price filter.</p>
                </div>
            </div>
        `;
        return;
    }

    productsGrid.innerHTML = products.map((product) => `
        <article class="product-card">
            <button class="product-image-wrap" type="button" onclick="showProductDetail(${product.id})" aria-label="Open ${escapeHtml(product.name)}">
                <img src="${escapeHtml(product.image_url || productFallback)}" alt="${escapeHtml(product.name)}" class="product-image" onerror="this.src='${productFallback}'">
                <span class="product-badge">${escapeHtml(product.category || 'Fashion')}</span>
            </button>
            <div class="product-info">
                <h3 class="product-name">${escapeHtml(product.name)}</h3>
                <p class="product-desc">${escapeHtml((product.description || 'Premium CatOff fashion essential.').slice(0, 92))}</p>
                <div class="product-price-row">
                    <span class="product-price">₹${formatPrice(product.price)}</span>
                    <span class="rating">4.${(Number(product.id) % 7) + 2} ★</span>
                </div>
                <div class="product-actions">
                    <button class="add-to-cart-btn" type="button" onclick="quickAddToCart(${product.id})">Add to Cart</button>
                    <button class="wishlist-btn" type="button" onclick="addToWishlist(${product.id})" aria-label="Add ${escapeHtml(product.name)} to wishlist">♡</button>
                </div>
                ${isAdmin ? `<div class="admin-actions"><button class="delete-btn" type="button" onclick="deleteProduct(${product.id})">Delete product</button></div>` : ''}
            </div>
        </article>
    `).join('');
}

function findProduct(productId) {
    return allProducts.find((product) => Number(product.id) === Number(productId));
}

async function quickAddToCart(productId) {
    await addToCart(productId, 1, 'M');
}

async function addToCart(productId, quantity = 1, size = 'M') {
    const product = findProduct(productId);
    if (!product) return showToast('Product not found', 'error');

    if (!currentUser) {
        const existing = guestCart.find((item) => Number(item.product_id) === Number(productId) && item.size === size);
        if (existing) existing.quantity += quantity;
        else guestCart.push({ product_id: productId, quantity, size });
        writeStorage('catoff_guest_cart', guestCart);
        refreshCounts();
        showToast('Added to guest cart. Sign in to place the order.', 'success');
        return;
    }

    try {
        const res = await fetch('/api/cart', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ product_id: productId, quantity, size })
        });
        if (!res.ok) throw new Error('Cart failed');
        showToast('Added to cart', 'success');
        await refreshCounts();
    } catch (err) {
        showToast('Could not add to cart', 'error');
    }
}

async function refreshCounts() {
    if (!currentUser) {
        const cartCount = guestCart.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
        document.getElementById('cartCount').textContent = cartCount;
        document.getElementById('wishlistCount').textContent = guestWishlist.length;
        return;
    }

    try {
        const [cartRes, wishlistRes] = await Promise.all([fetch('/api/cart'), fetch('/api/wishlist')]);
        const cart = await cartRes.json();
        const wishlist = await wishlistRes.json();
        document.getElementById('cartCount').textContent = cart.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
        document.getElementById('wishlistCount').textContent = wishlist.length;
    } catch (_) {}
}

async function getCart() {
    if (!currentUser) {
        return guestCart.map((item) => {
            const product = findProduct(item.product_id) || {};
            return { id: `guest-${item.product_id}-${item.size}`, ...item, ...product };
        }).filter((item) => item.name);
    }

    const res = await fetch('/api/cart');
    return res.json();
}

async function loadCart() {
    const cart = await getCart();
    renderCart(cart);
}

function renderCart(cart) {
    const cartItemsDiv = document.getElementById('cartItems');
    let subtotal = 0;

    if (!cart.length) {
        cartItemsDiv.innerHTML = '<div class="empty-state">Your cart is empty.</div>';
        updateTotals(0);
        document.getElementById('checkoutSection').style.display = 'none';
        return;
    }

    cartItemsDiv.innerHTML = cart.map((item) => {
        subtotal += Number(item.price || 0) * Number(item.quantity || 0);
        return `
            <div class="cart-item">
                <img src="${escapeHtml(item.image_url || productFallback)}" alt="${escapeHtml(item.name)}" onerror="this.src='${productFallback}'">
                <div>
                    <div class="cart-item-title">${escapeHtml(item.name)}</div>
                    <div class="cart-item-price">₹${formatPrice(item.price)} · Size ${escapeHtml(item.size || 'M')}</div>
                    <div class="cart-item-quantity">
                        <button type="button" onclick="updateQuantity('${item.id}', ${item.product_id}, '${escapeHtml(item.size || 'M')}', -1)">-</button>
                        <span>${item.quantity}</span>
                        <button type="button" onclick="updateQuantity('${item.id}', ${item.product_id}, '${escapeHtml(item.size || 'M')}', 1)">+</button>
                    </div>
                </div>
                <button class="remove-item" type="button" onclick="removeFromCart('${item.id}', ${item.product_id}, '${escapeHtml(item.size || 'M')}')">Remove</button>
            </div>
        `;
    }).join('');

    updateTotals(subtotal);
    document.getElementById('checkoutSection').style.display = 'grid';
}

function updateTotals(subtotal) {
    const delivery = subtotal > 0 && subtotal < 999 ? 99 : 0;
    document.getElementById('cartTotal').textContent = formatPrice(subtotal);
    document.getElementById('deliveryFee').textContent = delivery ? `₹${delivery}` : 'Free';
    document.getElementById('grandTotal').textContent = formatPrice(subtotal + delivery);
}

async function updateQuantity(cartId, productId, size, change) {
    if (!currentUser) {
        const item = guestCart.find((entry) => Number(entry.product_id) === Number(productId) && entry.size === size);
        if (!item) return;
        item.quantity += change;
        if (item.quantity <= 0) guestCart = guestCart.filter((entry) => entry !== item);
        writeStorage('catoff_guest_cart', guestCart);
        await loadCart();
        refreshCounts();
        return;
    }

    if (change < 0) {
        const cart = await getCart();
        const item = cart.find((entry) => Number(entry.id) === Number(cartId));
        if (item && item.quantity <= 1) return removeFromCart(cartId, productId, size);
    }

    await fetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: productId, quantity: change, size })
    });
    await loadCart();
    refreshCounts();
}

async function removeFromCart(cartId, productId, size) {
    if (!currentUser) {
        guestCart = guestCart.filter((item) => !(Number(item.product_id) === Number(productId) && item.size === size));
        writeStorage('catoff_guest_cart', guestCart);
    } else {
        await fetch(`/api/cart/${cartId}`, { method: 'DELETE' });
    }
    await loadCart();
    refreshCounts();
}

async function addToWishlist(productId) {
    const product = findProduct(productId);
    if (!product) return;

    if (!currentUser) {
        if (!guestWishlist.includes(productId)) guestWishlist.push(productId);
        writeStorage('catoff_guest_wishlist', guestWishlist);
        refreshCounts();
        showToast('Saved to guest wishlist', 'success');
        return;
    }

    try {
        const res = await fetch('/api/wishlist', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ product_id: productId })
        });
        if (!res.ok) throw new Error('Wishlist failed');
        showToast('Added to wishlist', 'success');
        refreshCounts();
    } catch (err) {
        showToast('Could not update wishlist', 'error');
    }
}

async function getWishlist() {
    if (!currentUser) {
        return guestWishlist.map((productId) => {
            const product = findProduct(productId) || {};
            return { product_id: productId, ...product };
        }).filter((item) => item.name);
    }

    const res = await fetch('/api/wishlist');
    return res.json();
}

async function loadWishlist() {
    const wishlist = await getWishlist();
    renderWishlist(wishlist);
}

function renderWishlist(wishlist) {
    const wishlistDiv = document.getElementById('wishlistItems');
    if (!wishlist.length) {
        wishlistDiv.innerHTML = '<div class="empty-state">Your wishlist is empty.</div>';
        return;
    }

    wishlistDiv.innerHTML = wishlist.map((item) => `
        <div class="wishlist-item">
            <img src="${escapeHtml(item.image_url || productFallback)}" alt="${escapeHtml(item.name)}" onerror="this.src='${productFallback}'">
            <div>
                <div class="wishlist-item-title">${escapeHtml(item.name)}</div>
                <div class="wishlist-item-price">₹${formatPrice(item.price)}</div>
            </div>
            <div class="stack-list">
                <button class="add-to-cart-btn" type="button" onclick="addToCart(${item.product_id || item.id}, 1, 'M')">Add to Cart</button>
                <button class="remove-wishlist" type="button" onclick="removeFromWishlist(${item.product_id || item.id})">Remove</button>
            </div>
        </div>
    `).join('');
}

async function removeFromWishlist(productId) {
    if (!currentUser) {
        guestWishlist = guestWishlist.filter((id) => Number(id) !== Number(productId));
        writeStorage('catoff_guest_wishlist', guestWishlist);
    } else {
        await fetch(`/api/wishlist/${productId}`, { method: 'DELETE' });
    }
    await loadWishlist();
    refreshCounts();
}

async function placeOrder() {
    if (!currentUser) {
        setModal(cartModal, false);
        setModal(loginModal, true);
        showToast('Sign in to place your order', 'warning');
        return;
    }

    const address = document.getElementById('shippingAddress').value.trim();
    if (!address) return showToast('Please enter a delivery address', 'warning');
    const paymentMethod = document.querySelector('input[name="paymentMethod"]:checked')?.value;
    if (!paymentMethod) return showToast('Please select an online payment method', 'warning');
    if (paymentMethod === 'cod') return showToast('Cash on Delivery is currently unavailable', 'warning');

    const cart = await getCart();
    if (!cart.length) return showToast('Your cart is empty', 'warning');

    const orderData = {
        shipping_address: address,
        payment_method: paymentMethod,
        cart_items: cart.map((item) => ({
            product_id: item.product_id,
            quantity: item.quantity,
            price: item.price,
            size: item.size,
            name: item.name
        }))
    };

    const orderRes = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderData)
    });

    if (orderRes.ok) {
        showToast(`Online payment selected: ${paymentLabel(paymentMethod)}. Order placed successfully`, 'success');
        document.getElementById('shippingAddress').value = '';
        setModal(cartModal, false);
        await refreshCounts();
        return;
    }

    showToast('Could not place order', 'error');
}

async function loadOrders() {
    if (!currentUser) {
        setModal(loginModal, true);
        return;
    }

    const res = await fetch('/api/orders');
    const orders = await res.json();
    const ordersDiv = document.getElementById('ordersList');

    if (!orders.length) {
        ordersDiv.innerHTML = '<div class="empty-state">No orders yet.</div>';
    } else {
        ordersDiv.innerHTML = orders.map((order) => `
            <details class="order-card">
                <summary>
                    <span>
                        <strong>Order #${order.id}</strong>
                        <small>${new Date(order.created_at).toLocaleString()}</small>
                    </span>
                    <span class="order-status ${escapeHtml(order.status)}">${escapeHtml(order.status)}</span>
                    <span class="order-total">₹${formatPrice(order.total_amount)}</span>
                </summary>
                <div class="order-details">
                    <div class="order-meta">
                        <p><strong>Payment:</strong> ${escapeHtml(paymentLabel(order.payment_method || 'online'))}</p>
                        <p><strong>Payment status:</strong> ${escapeHtml(paymentStatusLabel(order.payment_status || 'paid'))}</p>
                        <p><strong>Delivery address:</strong> ${escapeHtml(order.shipping_address || 'Not provided')}</p>
                    </div>
                    <div class="order-products">
                        ${(order.items || []).map((item) => `
                            <div class="order-product">
                                <img src="${escapeHtml(item.image_url || productFallback)}" alt="${escapeHtml(item.name)}" onerror="this.src='${productFallback}'">
                                <div>
                                    <strong>${escapeHtml(item.name)}</strong>
                                    <p>Qty ${item.quantity} · Size ${escapeHtml(item.size || 'M')} · ₹${formatPrice(item.price)}</p>
                                </div>
                            </div>
                        `).join('') || '<p>No item details available.</p>'}
                    </div>
                    ${order.status === 'pending' ? `<button class="cancel-order-btn" type="button" onclick="cancelOrder(${order.id})">Cancel Order</button>` : ''}
                </div>
            </details>
        `).join('');
    }

    setModal(ordersModal, true);
}

function paymentLabel(method) {
    const labels = {
        upi: 'UPI',
        card: 'Debit / Credit Card',
        netbanking: 'Net Banking',
        online: 'Online Payment'
    };
    return labels[method] || 'Online Payment';
}

function paymentStatusLabel(status) {
    const labels = {
        paid: 'Paid',
        refund_pending: 'Refund pending',
        refunded: 'Refunded'
    };
    return labels[status] || status;
}

async function cancelOrder(orderId) {
    if (!confirm('Cancel this order? Your online payment will be marked for refund.')) return;
    const res = await fetch(`/api/orders/${orderId}/cancel`, { method: 'PATCH' });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
        showToast(data.message || 'Order cancelled', 'success');
        await loadOrders();
    } else {
        showToast(data.error || 'Could not cancel order', 'error');
    }
}

function updatePaymentDetails() {
    const method = document.querySelector('input[name="paymentMethod"]:checked')?.value || 'upi';
    const details = {
        upi: 'You will be asked to complete UPI payment after placing the order.',
        card: 'Card payment will be processed through a secure online gateway.',
        netbanking: 'Net banking will redirect you to your bank after placing the order.'
    };
    document.getElementById('paymentDetails').textContent = details[method] || 'Select an online payment option to continue.';
}

async function deleteProduct(id) {
    if (!confirm('Delete this product?')) return;
    const res = await fetch(`/api/products/${id}`, { method: 'DELETE' });
    if (res.ok) {
        showToast('Product deleted', 'success');
        await loadProducts();
    } else {
        showToast('Delete failed', 'error');
    }
}

function openProductForm() {
    editingProductId = null;
    document.getElementById('modalTitle').textContent = 'Add New Product';
    productForm.reset();
    document.getElementById('imagePreview').innerHTML = '';
    setModal(productModal, true);
}

async function submitProductForm(event) {
    event.preventDefault();
    const formData = new FormData();
    formData.append('name', document.getElementById('productName').value.trim());
    formData.append('description', document.getElementById('productDesc').value.trim());
    formData.append('price', document.getElementById('productPrice').value);
    formData.append('category', document.getElementById('productCategory').value);
    formData.append('size', document.getElementById('productSize').value);

    const imageFile = document.getElementById('productImage').files[0];
    if (imageFile) formData.append('image', imageFile);

    const res = await fetch('/api/products', { method: 'POST', body: formData });
    if (res.ok) {
        setModal(productModal, false);
        productForm.reset();
        showToast('Product saved', 'success');
        await loadProducts();
    } else {
        const error = await res.json().catch(() => ({}));
        showToast(error.error || 'Failed to save product', 'error');
    }
}

window.showProductDetail = async function showProductDetail(productId) {
    const product = findProduct(productId);
    if (!product) return;

    currentDetailProduct = product;
    detailQuantity = 1;
    document.getElementById('detailImage').src = product.image_url || productFallback;
    document.getElementById('detailImage').alt = product.name || '';
    document.getElementById('detailName').textContent = product.name || 'Product';
    document.getElementById('detailPrice').textContent = formatPrice(product.price);
    document.getElementById('detailCategory').textContent = product.category || 'Fashion';
    document.getElementById('detailDesc').textContent = product.description || 'A curated CatOff style pick with everyday comfort and sharp finish.';
    document.getElementById('detailQuantity').textContent = '1';
    document.getElementById('detailSize').value = product.size || 'M';
    document.getElementById('detailActions').innerHTML = `
        <button id="detailAddToCart" class="add-to-cart-btn" type="button">Add to Cart</button>
        <button id="detailWishlist" class="wishlist-btn" type="button">Wishlist</button>
    `;
    document.getElementById('detailAddToCart').addEventListener('click', async () => {
        await addToCart(currentDetailProduct.id, detailQuantity, document.getElementById('detailSize').value);
        setModal(productDetailModal, false);
    });
    document.getElementById('detailWishlist').addEventListener('click', async () => {
        await addToWishlist(currentDetailProduct.id);
    });

    await loadReviews(productId);
    document.getElementById('addReviewSection').style.display = currentUser ? 'grid' : 'none';
    setModal(productDetailModal, true);
};

async function loadReviews(productId) {
    try {
        const res = await fetch(`/api/products/${productId}/reviews`);
        const reviews = await res.json();
        document.getElementById('detailRatingCount').textContent = `(${reviews.length} review${reviews.length === 1 ? '' : 's'})`;
        const reviewsDiv = document.getElementById('detailReviews');
        if (!reviews.length) {
            reviewsDiv.innerHTML = '<div class="empty-state">No reviews yet.</div>';
            return;
        }

        reviewsDiv.innerHTML = reviews.map((review) => `
            <div class="review-item">
                <div class="review-header">
                    <span>${escapeHtml(review.username)}</span>
                    <span>${'★'.repeat(Number(review.rating || 0))}</span>
                </div>
                <div class="review-comment">${escapeHtml(review.comment)}</div>
            </div>
        `).join('');
    } catch (_) {
        document.getElementById('detailReviews').innerHTML = '<div class="empty-state">Reviews could not load.</div>';
    }
}

async function submitReview() {
    if (!currentUser) return showToast('Please sign in first', 'warning');
    const rating = Number(document.getElementById('reviewRating').value);
    const comment = document.getElementById('reviewComment').value.trim();
    if (!comment) return showToast('Please write a review', 'warning');

    await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: currentDetailProduct.id, rating, comment })
    });
    document.getElementById('reviewComment').value = '';
    showToast('Review submitted', 'success');
    loadReviews(currentDetailProduct.id);
}

function setCategory(category) {
    currentCategory = category;
    searchCategory.value = category === 'all' ? 'all' : category;
    renderProducts();
}

function clearFilters() {
    currentCategory = 'all';
    searchQuery = '';
    searchInput.value = '';
    searchCategory.value = 'all';
    sortSelect.value = 'featured';
    maxPrice.value = '10000';
    renderProducts();
}

function setupEvents() {
    searchForm.addEventListener('submit', (event) => {
        event.preventDefault();
        searchQuery = searchInput.value;
        currentCategory = searchCategory.value;
        renderProducts();
    });

    categoryBtns.forEach((btn) => btn.addEventListener('click', () => setCategory(btn.dataset.category)));
    sortSelect.addEventListener('change', renderProducts);
    maxPrice.addEventListener('input', renderProducts);
    document.getElementById('clearFilters').addEventListener('click', clearFilters);

    document.querySelector('[data-scroll-products]').addEventListener('click', () => {
        document.getElementById('productsSection').scrollIntoView({ behavior: 'smooth' });
    });
    document.querySelector('[data-filter-button]').addEventListener('click', (event) => setCategory(event.currentTarget.dataset.filterButton));

    document.querySelector('.nav-hamburger').addEventListener('click', () => {
        document.querySelector('.nav-links').classList.toggle('open');
    });
    document.querySelectorAll('.nav-links a').forEach((link) => {
        link.addEventListener('click', (event) => {
            event.preventDefault();
            const filter = link.dataset.filter;
            if (filter === 'sale') {
                maxPrice.value = '3000';
                renderProducts();
                document.getElementById('productsSection').scrollIntoView({ behavior: 'smooth' });
            } else {
                setCategory(filter || 'all');
                document.getElementById('productsSection').scrollIntoView({ behavior: 'smooth' });
            }
        });
    });

    userInfoTop.addEventListener('click', async () => {
        if (!currentUser) setModal(loginModal, true);
        else {
            await fetch('/api/logout');
            currentUser = null;
            isAdmin = false;
            updateUserDisplay();
            refreshCounts();
            showToast('Signed out');
        }
    });

    document.getElementById('googleLoginBtn').addEventListener('click', () => {
        window.location.href = '/auth/google';
    });
    document.querySelector('.close-login-secondary').addEventListener('click', () => setModal(loginModal, false));
    cartIcon.addEventListener('click', async () => {
        await loadCart();
        setModal(cartModal, true);
    });
    wishlistIcon.addEventListener('click', async () => {
        await loadWishlist();
        setModal(wishlistModal, true);
    });
    document.querySelector('.returns-orders').addEventListener('click', loadOrders);
    document.getElementById('checkoutBtn').addEventListener('click', placeOrder);
    document.querySelectorAll('input[name="paymentMethod"]').forEach((input) => {
        input.addEventListener('change', updatePaymentDetails);
    });

    floatingAddBtn.addEventListener('click', openProductForm);
    productForm.addEventListener('submit', submitProductForm);
    document.getElementById('productImage').addEventListener('change', previewImage);

    document.getElementById('qtyMinus').addEventListener('click', () => {
        if (detailQuantity > 1) detailQuantity -= 1;
        document.getElementById('detailQuantity').textContent = detailQuantity;
    });
    document.getElementById('qtyPlus').addEventListener('click', () => {
        detailQuantity += 1;
        document.getElementById('detailQuantity').textContent = detailQuantity;
    });
    document.getElementById('submitReviewBtn').addEventListener('click', submitReview);
    document.getElementById('sizeGuideLink').addEventListener('click', () => setModal(sizeGuideModal, true));

    document.querySelectorAll('.modal-close').forEach((button) => {
        button.addEventListener('click', () => setModal(button.closest('.modal'), false));
    });
    document.querySelectorAll('.modal').forEach((modal) => {
        modal.addEventListener('click', (event) => {
            if (event.target === modal) setModal(modal, false);
        });
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') document.querySelectorAll('.modal').forEach((modal) => setModal(modal, false));
    });

    setupTheme();
    updatePaymentDetails();
}

function previewImage(event) {
    const file = event.target.files[0];
    const preview = document.getElementById('imagePreview');
    if (!file) {
        preview.innerHTML = '';
        return;
    }

    const url = URL.createObjectURL(file);
    preview.innerHTML = `<img src="${url}" alt="Product preview" style="width:100%;max-height:220px;object-fit:cover;border-radius:8px;">`;
}

function setupTheme() {
    const themeBtn = document.getElementById('themeToggle');
    const savedTheme = localStorage.getItem('catoff_theme') || 'light';
    document.documentElement.setAttribute('data-theme', savedTheme);
    themeBtn.textContent = savedTheme === 'dark' ? 'Light' : 'Dark';
    themeBtn.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme');
        const next = current === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem('catoff_theme', next);
        themeBtn.textContent = next === 'dark' ? 'Light' : 'Dark';
    });
}

setupEvents();
loadCurrentUser().finally(() => {
    const loader = document.getElementById('pageLoader');
    if (loader) {
        loader.classList.add('hide');
        // Clean it up from DOM after animation finishes
        setTimeout(() => loader.remove(), 500);
    }
});
