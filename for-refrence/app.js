// ==================== DATA LAYER (localStorage) ====================
const DB = {
    get(key) { return JSON.parse(localStorage.getItem(key) || '[]'); },
    set(key, data) { localStorage.setItem(key, JSON.stringify(data)); },
    nextId(key) {
        const items = this.get(key);
        return items.length ? Math.max(...items.map(i => i.id)) + 1 : 1;
    }
};

function addRecord(key, record) {
    const items = DB.get(key);
    record.id = DB.nextId(key);
    record.created_at = new Date().toISOString();
    items.push(record);
    DB.set(key, items);
    return record;
}

function deleteRecord(key, id) {
    DB.set(key, DB.get(key).filter(i => i.id !== id));
}

function updateRecord(key, id, updates) {
    const items = DB.get(key);
    const idx = items.findIndex(i => i.id === id);
    if (idx !== -1) { Object.assign(items[idx], updates); DB.set(key, items); }
}

// ==================== TOAST ====================
function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 2500);
}

// ==================== NAVIGATION ====================
let currentNav = 'dashboard';
function showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(id).classList.add('active');
    document.querySelectorAll('nav button').forEach(b => b.classList.remove('nav-active'));
    const btn = document.querySelector(`nav button[data-screen="${id}"]`);
    if (btn) btn.classList.add('nav-active');
    currentNav = id;
    renderAll();
}

// ==================== RENDER ALL ====================
function renderAll() {
    renderDashboard();
    renderVendors();
    renderProducts();
    renderInventory();
    renderSales();
    renderPurchaseOrders();
    populateSelects();
}

function populateSelects() {
    const vendors = DB.get('vendors');
    const products = DB.get('products');
    document.querySelectorAll('.vendor-select').forEach(sel => {
        const val = sel.value;
        sel.innerHTML = '<option value="">Select Vendor</option>' +
            vendors.map(v => `<option value="${v.id}">${v.vendor_name}</option>`).join('');
        if (val) sel.value = val;
    });
    document.querySelectorAll('.product-select').forEach(sel => {
        const val = sel.value;
        sel.innerHTML = '<option value="">Select Product</option>' +
            products.map(p => `<option value="${p.id}">${p.product_name} ($${p.unit_price})</option>`).join('');
        if (val) sel.value = val;
    });
}

// ==================== DASHBOARD ====================
function renderDashboard() {
    const products = DB.get('products');
    const inventory = DB.get('inventory');
    const sales = DB.get('sales');
    const pos = DB.get('purchase_orders');

    let lowStock = 0, critical = 0, okStock = 0;
    const invMap = {};
    inventory.forEach(inv => { invMap[inv.product_id] = inv.current_stock; });

    products.forEach(p => {
        const stock = invMap[p.id] !== undefined ? invMap[p.id] : 0;
        if (stock <= 0) critical++;
        else if (stock <= p.safety_stock) lowStock++;
        else okStock++;
    });

    document.getElementById('stat-products').textContent = products.length;
    document.getElementById('stat-low').textContent = lowStock;
    document.getElementById('stat-critical').textContent = critical;
    document.getElementById('stat-orders').textContent = pos.filter(o => o.status === 'Pending').length;

    let html = '';
    products.forEach(p => {
        const stock = invMap[p.id] !== undefined ? invMap[p.id] : 0;
        let status, badge;
        if (stock <= 0) { status = 'OUT'; badge = 'badge-critical'; }
        else if (stock <= p.safety_stock) { status = 'LOW'; badge = 'badge-low'; }
        else { status = 'OK'; badge = 'badge-ok'; }
        html += `<tr>
            <td>${p.product_name}</td><td>${p.category}</td>
            <td>${stock}</td><td>${p.safety_stock}</td>
            <td><span class="badge ${badge}">${status}</span></td>
            <td>${status !== 'OK' ? `<button class="btn btn-sm btn-primary" onclick="showScreen('purchase_orders')">⟡ Order</button>` : '—'}</td>
        </tr>`;
    });
    document.getElementById('dash-inventory-body').innerHTML = html || '<tr><td colspan="6" class="empty-state">No products yet. Add some in Products tab.</td></tr>';
}

// ==================== VENDORS ====================
function renderVendors() {
    const vendors = DB.get('vendors');
    let html = '';
    vendors.forEach(v => {
        html += `<tr>
            <td>${v.vendor_name}</td><td>${v.contact_name || '—'}</td>
            <td>${v.phone || '—'}</td><td>${v.email || '—'}</td>
            <td>${v.lead_time_days || '—'} days</td>
            <td>
                <button class="btn btn-sm btn-danger" onclick="deleteVendor(${v.id})">✕</button>
            </td>
        </tr>`;
    });
    document.getElementById('vendors-body').innerHTML = html || '<tr><td colspan="6" class="empty-state">No vendors added yet.</td></tr>';
}

function addVendor() {
    const f = document.getElementById('vendor-form');
    const name = f.querySelector('[name="vendor_name"]').value.trim();
    if (!name) { toast('Vendor name is required'); return; }
    addRecord('vendors', {
        vendor_name: name,
        contact_name: f.querySelector('[name="contact_name"]').value.trim(),
        phone: f.querySelector('[name="phone"]').value.trim(),
        email: f.querySelector('[name="email"]').value.trim(),
        address: f.querySelector('[name="address"]').value.trim(),
        lead_time_days: parseInt(f.querySelector('[name="lead_time_days"]').value) || 0
    });
    f.reset();
    toast('✓ Vendor added');
    renderAll();
}

function deleteVendor(id) {
    if (confirm('Delete this vendor?')) { deleteRecord('vendors', id); toast('Vendor deleted'); renderAll(); }
}

// ==================== PRODUCTS ====================
function renderProducts() {
    const products = DB.get('products');
    const vendors = DB.get('vendors');
    const vMap = {}; vendors.forEach(v => { vMap[v.id] = v.vendor_name; });
    let html = '';
    products.forEach(p => {
        html += `<tr>
            <td>${p.product_name}</td><td>${p.category || '—'}</td>
            <td>$${parseFloat(p.unit_price).toFixed(2)}</td><td>${p.safety_stock}</td>
            <td>${vMap[p.vendor_id] || '—'}</td>
            <td><button class="btn btn-sm btn-danger" onclick="deleteProduct(${p.id})">✕</button></td>
        </tr>`;
    });
    document.getElementById('products-body').innerHTML = html || '<tr><td colspan="6" class="empty-state">No products added yet.</td></tr>';
}

function addProduct() {
    const f = document.getElementById('product-form');
    const name = f.querySelector('[name="product_name"]').value.trim();
    if (!name) { toast('Product name is required'); return; }
    const product = addRecord('products', {
        product_name: name,
        category: f.querySelector('[name="category"]').value.trim(),
        unit_price: parseFloat(f.querySelector('[name="unit_price"]').value) || 0,
        safety_stock: parseInt(f.querySelector('[name="safety_stock"]').value) || 0,
        vendor_id: parseInt(f.querySelector('[name="vendor_id"]').value) || null
    });
    // Auto-create inventory entry
    addRecord('inventory', { product_id: product.id, current_stock: 0, last_updated: new Date().toISOString() });
    f.reset();
    toast('✓ Product added');
    renderAll();
}

function deleteProduct(id) {
    if (confirm('Delete this product?')) {
        deleteRecord('products', id);
        const inv = DB.get('inventory').filter(i => i.product_id !== id);
        DB.set('inventory', inv);
        toast('Product deleted');
        renderAll();
    }
}

// ==================== INVENTORY ====================
function renderInventory() {
    const inventory = DB.get('inventory');
    const products = DB.get('products');
    const pMap = {}; products.forEach(p => { pMap[p.id] = p; });
    let html = '';
    inventory.forEach(inv => {
        const p = pMap[inv.product_id];
        if (!p) return;
        html += `<tr>
            <td>${p.product_name}</td>
            <td>${inv.current_stock}</td>
            <td>
                <input type="number" value="${inv.current_stock}" style="width:80px" id="inv-stock-${inv.id}">
                <button class="btn btn-sm btn-primary" onclick="updateStock(${inv.id})">Update</button>
            </td>
        </tr>`;
    });
    document.getElementById('inventory-body').innerHTML = html || '<tr><td colspan="3" class="empty-state">No inventory records.</td></tr>';
}

function updateStock(invId) {
    const val = parseInt(document.getElementById('inv-stock-' + invId).value);
    if (isNaN(val) || val < 0) { toast('Enter a valid stock number'); return; }
    updateRecord('inventory', invId, { current_stock: val, last_updated: new Date().toISOString() });
    toast('✓ Stock updated');
    renderAll();
}

// ==================== SALES ====================
let saleItems = [];

function addSaleItemRow() {
    saleItems.push({ product_id: '', quantity: 1 });
    renderSaleItemRows();
}

function removeSaleItemRow(idx) {
    saleItems.splice(idx, 1);
    renderSaleItemRows();
}

function renderSaleItemRows() {
    const products = DB.get('products');
    let html = '';
    saleItems.forEach((item, idx) => {
        html += `<div class="sale-item-row">
            <select onchange="saleItems[${idx}].product_id=parseInt(this.value)" class="product-select">
                <option value="">Product</option>
                ${products.map(p => `<option value="${p.id}" ${item.product_id == p.id ? 'selected' : ''}>${p.product_name} ($${p.unit_price})</option>`).join('')}
            </select>
            <input type="number" min="1" value="${item.quantity}" placeholder="Qty" style="width:80px"
                onchange="saleItems[${idx}].quantity=parseInt(this.value)">
            <button class="btn btn-sm btn-danger" onclick="removeSaleItemRow(${idx})">✕</button>
        </div>`;
    });
    document.getElementById('sale-items-container').innerHTML = html;
}

function submitSale() {
    // Read values from DOM at submit time for reliability
    const rows = document.querySelectorAll('#sale-items-container .sale-item-row');
    if (!rows.length) { toast('Add at least one item'); return; }
    const items = [];
    let valid = true;
    rows.forEach(row => {
        const pid = parseInt(row.querySelector('select').value);
        const qty = parseInt(row.querySelector('input[type="number"]').value) || 0;
        if (!pid || qty <= 0) valid = false;
        else items.push({ product_id: pid, quantity: qty });
    });
    if (!valid || !items.length) { toast('Select a product and quantity for each item'); return; }

    const products = DB.get('products');
    const pMap = {}; products.forEach(p => { pMap[p.id] = p; });
    let total = 0;
    items.forEach(i => { total += (pMap[i.product_id]?.unit_price || 0) * i.quantity; });

    const sale = addRecord('sales', { sale_date: new Date().toISOString(), total_amount: total });

    items.forEach(item => {
        const p = pMap[item.product_id];
        addRecord('sale_items', {
            sale_id: sale.id,
            product_id: item.product_id,
            quantity: item.quantity,
            unit_price: p ? p.unit_price : 0
        });
        const inv = DB.get('inventory').find(i => i.product_id === item.product_id);
        if (inv) updateRecord('inventory', inv.id, {
            current_stock: Math.max(0, inv.current_stock - item.quantity),
            last_updated: new Date().toISOString()
        });
    });

    saleItems = [];
    renderSaleItemRows();
    toast('✓ Sale recorded');
    renderAll();
}

function renderSales() {
    const sales = DB.get('sales');
    const allItems = DB.get('sale_items');
    const products = DB.get('products');
    const pMap = {}; products.forEach(p => { pMap[p.id] = p; });
    let html = '';
    sales.slice().reverse().forEach(s => {
        const items = allItems.filter(i => i.sale_id === s.id);
        const details = items.map(i => `${pMap[i.product_id]?.product_name || '?'} × ${i.quantity}`).join(', ');
        html += `<tr>
            <td>#${s.id}</td>
            <td>${new Date(s.sale_date).toLocaleDateString()}</td>
            <td>${details}</td>
            <td>$${parseFloat(s.total_amount).toFixed(2)}</td>
            <td><button class="btn btn-sm btn-danger" onclick="deleteSale(${s.id})">✕</button></td>
        </tr>`;
    });
    document.getElementById('sales-body').innerHTML = html || '<tr><td colspan="5" class="empty-state">No sales recorded yet.</td></tr>';
}

function deleteSale(id) {
    if (confirm('Delete this sale?')) {
        deleteRecord('sales', id);
        DB.set('sale_items', DB.get('sale_items').filter(i => i.sale_id !== id));
        toast('Sale deleted'); renderAll();
    }
}

// ==================== PURCHASE ORDERS ====================
let poItems = [];

function addPoItemRow() {
    poItems.push({ product_id: '', quantity: 1 });
    renderPoItemRows();
}

function removePoItemRow(idx) {
    poItems.splice(idx, 1);
    renderPoItemRows();
}

function renderPoItemRows() {
    const products = DB.get('products');
    let html = '';
    poItems.forEach((item, idx) => {
        html += `<div class="sale-item-row">
            <select onchange="poItems[${idx}].product_id=parseInt(this.value)">
                <option value="">Product</option>
                ${products.map(p => `<option value="${p.id}" ${item.product_id == p.id ? 'selected' : ''}>${p.product_name} ($${p.unit_price})</option>`).join('')}
            </select>
            <input type="number" min="1" value="${item.quantity}" placeholder="Qty" style="width:80px"
                onchange="poItems[${idx}].quantity=parseInt(this.value)">
            <input type="number" min="0" step="0.01" value="${item.unit_cost || ''}" placeholder="Unit Cost" style="width:100px"
                onchange="poItems[${idx}].unit_cost=parseFloat(this.value)">
            <button class="btn btn-sm btn-danger" onclick="removePoItemRow(${idx})">✕</button>
        </div>`;
    });
    document.getElementById('po-items-container').innerHTML = html;
}

function submitPO() {
    const vendorId = parseInt(document.getElementById('po-vendor').value);
    const expDate = document.getElementById('po-exp-date').value;
    if (!vendorId) { toast('Select a vendor'); return; }

    // Read values from DOM at submit time for reliability
    const rows = document.querySelectorAll('#po-items-container .sale-item-row');
    if (!rows.length) { toast('Add at least one item'); return; }
    const items = [];
    let valid = true;
    rows.forEach(row => {
        const inputs = row.querySelectorAll('input[type="number"]');
        const pid = parseInt(row.querySelector('select').value);
        const qty = parseInt(inputs[0].value) || 0;
        const cost = parseFloat(inputs[1]?.value) || 0;
        if (!pid || qty <= 0) valid = false;
        else items.push({ product_id: pid, quantity: qty, unit_cost: cost });
    });
    if (!valid || !items.length) { toast('Select a product and quantity for each item'); return; }

    const po = addRecord('purchase_orders', {
        vendor_id: vendorId,
        order_date: new Date().toISOString(),
        expected_delivery_date: expDate || null,
        actual_delivery_date: null,
        status: 'Pending'
    });
    items.forEach(item => {
        addRecord('purchase_order_items', {
            po_id: po.id,
            product_id: item.product_id,
            quantity: item.quantity,
            unit_cost: item.unit_cost || 0
        });
    });
    poItems = [];
    renderPoItemRows();
    document.getElementById('po-form').reset();
    toast('✓ Purchase Order created');
    renderAll();
}

function renderPurchaseOrders() {
    const pos = DB.get('purchase_orders');
    const poItemsAll = DB.get('purchase_order_items');
    const vendors = DB.get('vendors');
    const products = DB.get('products');
    const vMap = {}; vendors.forEach(v => { vMap[v.id] = v.vendor_name; });
    const pMap = {}; products.forEach(p => { pMap[p.id] = p; });

    let html = '';
    pos.slice().reverse().forEach(po => {
        const items = poItemsAll.filter(i => i.po_id === po.id);
        const details = items.map(i => `${pMap[i.product_id]?.product_name || '?'} × ${i.quantity}`).join(', ');
        const badgeClass = po.status === 'Delivered' ? 'badge-delivered' : po.status === 'Ordered' ? 'badge-ordered' : 'badge-pending';
        html += `<tr>
            <td>#PO${String(po.id).padStart(3,'0')}</td>
            <td>${vMap[po.vendor_id] || '—'}</td>
            <td>${new Date(po.order_date).toLocaleDateString()}</td>
            <td>${details}</td>
            <td><span class="badge ${badgeClass}">${po.status}</span></td>
            <td>
                ${po.status === 'Pending' ? `<button class="btn btn-sm btn-outline" onclick="markPO(${po.id},'Ordered')">Mark Ordered</button>` : ''}
                ${po.status === 'Ordered' ? `<button class="btn btn-sm btn-primary" onclick="receivePO(${po.id})">Receive</button>` : ''}
                <button class="btn btn-sm btn-danger" onclick="deletePO(${po.id})">✕</button>
            </td>
        </tr>`;
    });
    document.getElementById('po-body').innerHTML = html || '<tr><td colspan="6" class="empty-state">No purchase orders yet.</td></tr>';
}

function markPO(id, status) {
    updateRecord('purchase_orders', id, { status });
    toast(`PO marked as ${status}`);
    renderAll();
}

function receivePO(id) {
    updateRecord('purchase_orders', id, { status: 'Delivered', actual_delivery_date: new Date().toISOString() });
    // Add items to inventory
    const items = DB.get('purchase_order_items').filter(i => i.po_id === id);
    items.forEach(item => {
        const inv = DB.get('inventory').find(i => i.product_id === item.product_id);
        if (inv) {
            updateRecord('inventory', inv.id, {
                current_stock: inv.current_stock + item.quantity,
                last_updated: new Date().toISOString()
            });
        }
    });
    toast('✓ PO received — inventory updated');
    renderAll();
}

function deletePO(id) {
    if (confirm('Delete this PO?')) {
        deleteRecord('purchase_orders', id);
        DB.set('purchase_order_items', DB.get('purchase_order_items').filter(i => i.po_id !== id));
        toast('PO deleted'); renderAll();
    }
}

// ==================== SEED DATA ====================
function seedIfEmpty() {
    if (DB.get('vendors').length) return;
    addRecord('vendors', { vendor_name: 'TechParts Co.', contact_name: 'John Smith', phone: '555-0101', email: 'john@techparts.com', address: '123 Tech Ave', lead_time_days: 5 });
    addRecord('vendors', { vendor_name: 'Global Supplies', contact_name: 'Jane Doe', phone: '555-0202', email: 'jane@global.com', address: '456 Supply Rd', lead_time_days: 7 });

    const p1 = addRecord('products', { product_name: 'Laptop', category: 'Electronics', unit_price: 899.99, safety_stock: 40, vendor_id: 1 });
    const p2 = addRecord('products', { product_name: 'Wireless Mouse', category: 'Accessories', unit_price: 29.99, safety_stock: 30, vendor_id: 1 });
    const p3 = addRecord('products', { product_name: 'Mechanical Keyboard', category: 'Accessories', unit_price: 79.99, safety_stock: 20, vendor_id: 2 });

    addRecord('inventory', { product_id: p1.id, current_stock: 50, last_updated: new Date().toISOString() });
    addRecord('inventory', { product_id: p2.id, current_stock: 120, last_updated: new Date().toISOString() });
    addRecord('inventory', { product_id: p3.id, current_stock: 10, last_updated: new Date().toISOString() });
}

// ==================== INIT ====================
document.addEventListener('DOMContentLoaded', () => {
    seedIfEmpty();
    showScreen('dashboard');
});
