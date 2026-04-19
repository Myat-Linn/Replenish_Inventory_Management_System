'use client';

import React, { useState, useEffect } from 'react';
import * as actions from '@/lib/actions';

export default function InventoryApp() {
  const [currentNav, setCurrentNav] = useState('dashboard');
  const [toastMsg, setToastMsg] = useState('');
  const [showToast, setShowToast] = useState(false);

  // Global State
  const [vendors, setVendors] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [inventory, setInventory] = useState<any[]>([]);
  const [sales, setSales] = useState<any[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<any[]>([]);

  // Local Form States
  const [saleItems, setSaleItems] = useState<any[]>([]);
  const [poItems, setPoItems] = useState<any[]>([]);
  const [stockUpdates, setStockUpdates] = useState<any>({});

  const loadAllData = async () => {
    try {
      const [_vendors, _products, _inventory, _sales, _pos] = await Promise.all([
        actions.getVendors(),
        actions.getProducts(),
        actions.getInventory(),
        actions.getSales(),
        actions.getPurchaseOrders(),
      ]);
      setVendors(_vendors);
      setProducts(_products);
      setInventory(_inventory);
      setSales(_sales);
      setPurchaseOrders(_pos);
    } catch (e) {
      console.error(e);
      triggerToast('Error loading data from database. Make sure MySQL is running and .env is configured.');
    }
  };

  useEffect(() => {
    // Attempt seeding first
    actions.seedIfEmpty()
      .then(() => loadAllData())
      .catch(e => {
        console.error("DB connection or seed failed:", e);
        triggerToast('Database initialization failed. Check your MySQL connection.');
      });
  }, []);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setShowToast(true);
    setTimeout(() => setShowToast(false), 2500);
  };

  const navButtons = [
    { id: 'dashboard', icon: '📊', label: 'Dashboard' },
    { id: 'vendors', icon: '🏢', label: 'Vendors' },
    { id: 'products', icon: '📦', label: 'Products' },
    { id: 'inventory', icon: '🗄️', label: 'Inventory' },
    { id: 'sales', icon: '💰', label: 'Sales' },
    { id: 'purchase_orders', icon: '📋', label: 'Purchase Orders' },
  ];

  // --- Handlers ---

  const handleAddVendor = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const target = e.currentTarget;
    const fd = new FormData(target);
    const data = {
      vendor_name: fd.get('vendor_name'),
      contact_name: fd.get('contact_name'),
      phone: fd.get('phone'),
      email: fd.get('email'),
      address: fd.get('address'),
      lead_time_days: parseInt(fd.get('lead_time_days') as string) || 0,
    };
    if (!data.vendor_name) { triggerToast('Vendor name required'); return; }
    
    await actions.addVendor(data);
    triggerToast('✓ Vendor added');
    target.reset();
    loadAllData();
  };

  const handleDeleteVendor = async (id: number) => {
    if (confirm('Delete this vendor?')) {
      await actions.deleteVendor(id);
      triggerToast('Vendor deleted');
      loadAllData();
    }
  };

  const handleAddProduct = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const target = e.currentTarget;
    const fd = new FormData(target);
    const data = {
      product_name: fd.get('product_name'),
      category: fd.get('category'),
      unit_price: parseFloat(fd.get('unit_price') as string) || 0,
      safety_stock: parseInt(fd.get('safety_stock') as string) || 0,
      vendor_id: parseInt(fd.get('vendor_id') as string) || null,
    };
    if (!data.product_name) { triggerToast('Product name required'); return; }

    await actions.addProduct(data);
    triggerToast('✓ Product added');
    target.reset();
    loadAllData();
  };

  const handleDeleteProduct = async (id: number) => {
    if (confirm('Delete this product?')) {
      await actions.deleteProduct(id);
      triggerToast('Product deleted');
      loadAllData();
    }
  };

  const handleUpdateStock = async (invId: number) => {
    const val = parseInt(stockUpdates[invId]);
    if (isNaN(val) || val < 0) { triggerToast('Enter a valid stock number'); return; }
    await actions.updateStock(invId, val);
    triggerToast('✓ Stock updated');
    loadAllData();
  };

  const handleAddSaleRow = () => {
    setSaleItems([...saleItems, { product_id: '', quantity: 1 }]);
  };

  const handleRemoveSaleRow = (idx: number) => {
    const newItems = [...saleItems];
    newItems.splice(idx, 1);
    setSaleItems(newItems);
  };

  const handleSaleItemChange = (idx: number, field: string, value: any) => {
    const newItems = [...saleItems];
    newItems[idx][field] = value;
    setSaleItems(newItems);
  };

  const handleSubmitSale = async () => {
    if (!saleItems.length) { triggerToast('Add at least one item'); return; }
    const validItems = saleItems.filter(i => parseInt(i.product_id) && parseInt(i.quantity) > 0);
    if (!validItems.length) { triggerToast('Select a product and quantity for each item'); return; }

    await actions.submitSale(validItems.map(i => ({ product_id: parseInt(i.product_id), quantity: parseInt(i.quantity) })));
    setSaleItems([]);
    triggerToast('✓ Sale recorded');
    loadAllData();
  };

  const handleDeleteSale = async (id: number) => {
    if (confirm('Delete this sale?')) {
      await actions.deleteSale(id);
      triggerToast('Sale deleted');
      loadAllData();
    }
  };

  const handleAddPoRow = () => {
    setPoItems([...poItems, { product_id: '', quantity: 1, unit_cost: '' }]);
  };

  const handleRemovePoRow = (idx: number) => {
    const newItems = [...poItems];
    newItems.splice(idx, 1);
    setPoItems(newItems);
  };

  const handlePoItemChange = (idx: number, field: string, value: any) => {
    const newItems = [...poItems];
    newItems[idx][field] = value;
    setPoItems(newItems);
  };

  const handleSubmitPO = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const target = e.currentTarget;
    const fd = new FormData(target);
    const vendor_id = parseInt(fd.get('vendor_id') as string);
    const expected_delivery_date = fd.get('expected_delivery_date');

    if (!vendor_id) { triggerToast('Select a vendor'); return; }
    if (!poItems.length) { triggerToast('Add at least one item'); return; }
    
    const validItems = poItems.filter(i => parseInt(i.product_id) && parseInt(i.quantity) > 0);
    if (!validItems.length) { triggerToast('Select valid products'); return; }

    await actions.submitPO(
      { vendor_id, expected_delivery_date },
      validItems.map(i => ({ product_id: parseInt(i.product_id), quantity: parseInt(i.quantity), unit_cost: parseFloat(i.unit_cost) || 0 }))
    );

    setPoItems([]);
    target.reset();
    triggerToast('✓ Purchase Order created');
    loadAllData();
  };

  const handleMarkPO = async (id: number, status: string) => {
    await actions.markPO(id, status);
    triggerToast(`PO marked as ${status}`);
    loadAllData();
  };

  const handleReceivePO = async (id: number) => {
    await actions.receivePO(id);
    triggerToast('✓ PO received — inventory updated');
    loadAllData();
  };

  const handleDeletePO = async (id: number) => {
    if (confirm('Delete this PO?')) {
      await actions.deletePO(id);
      triggerToast('PO deleted');
      loadAllData();
    }
  };

  // --- Render Helpers ---

  // Dashboard calculations
  let lowStock = 0, critical = 0, okStock = 0;
  const invMap: Record<number, number> = {};
  inventory.forEach(inv => { invMap[inv.product_id] = inv.current_stock; });

  products.forEach(p => {
      const stock = invMap[p.id] !== undefined ? invMap[p.id] : 0;
      if (stock <= 0) critical++;
      else if (stock <= p.safety_stock) lowStock++;
      else okStock++;
  });
  
  const pendingOrders = purchaseOrders.filter(o => o.status === 'Pending').length;

  return (
    <>
      <header>
          <div className="logo">IR</div>
          <h1>Inventory Replenishment System</h1>
      </header>

      <nav>
        {navButtons.map(btn => (
          <button 
            key={btn.id}
            data-screen={btn.id} 
            className={currentNav === btn.id ? 'nav-active' : ''} 
            onClick={() => setCurrentNav(btn.id)}
          >
            {btn.icon} {btn.label}
          </button>
        ))}
      </nav>

      <div className="container">
        
        {/* ========== DASHBOARD ========== */}
        {currentNav === 'dashboard' && (
          <div id="dashboard" className="screen active">
              <div className="page-title"><span>📊</span> Dashboard</div>
              <div className="stats-grid">
                  <div className="stat-card"><div className="label">Total Products</div><div className="value accent">{products.length}</div></div>
                  <div className="stat-card"><div className="label">Low Stock</div><div className="value warning">{lowStock}</div></div>
                  <div className="stat-card"><div className="label">Out of Stock</div><div className="value danger">{critical}</div></div>
                  <div className="stat-card"><div className="label">Pending Orders</div><div className="value accent">{pendingOrders}</div></div>
              </div>
              <div className="table-section">
                  <div className="table-header">📋 Inventory Overview</div>
                  <table>
                      <thead><tr><th>Product</th><th>Category</th><th>Stock</th><th>Safety Stock</th><th>Status</th><th>Action</th></tr></thead>
                      <tbody>
                        {products.length === 0 ? (
                          <tr><td colSpan={6} className="empty-state">No products yet. Add some in Products tab.</td></tr>
                        ) : (
                          products.map(p => {
                            const stock = invMap[p.id] !== undefined ? invMap[p.id] : 0;
                            let status, badge;
                            if (stock <= 0) { status = 'OUT'; badge = 'badge-critical'; }
                            else if (stock <= p.safety_stock) { status = 'LOW'; badge = 'badge-low'; }
                            else { status = 'OK'; badge = 'badge-ok'; }
                            return (
                              <tr key={p.id}>
                                  <td>{p.product_name}</td><td>{p.category}</td>
                                  <td>{stock}</td><td>{p.safety_stock}</td>
                                  <td><span className={`badge ${badge}`}>{status}</span></td>
                                  <td>{status !== 'OK' ? <button className="btn btn-sm btn-primary" onClick={() => setCurrentNav('purchase_orders')}>⟡ Order</button> : '—'}</td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                  </table>
              </div>
          </div>
        )}

        {/* ========== VENDORS ========== */}
        {currentNav === 'vendors' && (
          <div id="vendors" className="screen active">
              <div className="page-title"><span>🏢</span> Vendor Management</div>
              <div className="form-section">
                  <h3>➕ Add Vendor</h3>
                  <form id="vendor-form" onSubmit={handleAddVendor}>
                      <div className="form-grid">
                          <div className="form-group"><label>Vendor Name *</label><input name="vendor_name" required placeholder="e.g. TechParts Co." /></div>
                          <div className="form-group"><label>Contact Name</label><input name="contact_name" placeholder="e.g. John Smith" /></div>
                          <div className="form-group"><label>Phone</label><input name="phone" placeholder="e.g. 555-0101" /></div>
                          <div className="form-group"><label>Email</label><input name="email" type="email" placeholder="john@example.com" /></div>
                          <div className="form-group"><label>Lead Time (days)</label><input name="lead_time_days" type="number" min="0" placeholder="7" /></div>
                          <div className="form-group"><label>Address</label><textarea name="address" placeholder="123 Main St"></textarea></div>
                      </div>
                      <div className="form-actions"><button type="submit" className="btn btn-primary">💾 Save Vendor</button></div>
                  </form>
              </div>
              <div className="table-section">
                  <div className="table-header">📋 Vendor List</div>
                  <table>
                      <thead><tr><th>Name</th><th>Contact</th><th>Phone</th><th>Email</th><th>Lead Time</th><th>Actions</th></tr></thead>
                      <tbody>
                        {vendors.length === 0 ? (
                          <tr><td colSpan={6} className="empty-state">No vendors added yet.</td></tr>
                        ) : (
                          vendors.map(v => (
                            <tr key={v.id}>
                                <td>{v.vendor_name}</td><td>{v.contact_name || '—'}</td>
                                <td>{v.phone || '—'}</td><td>{v.email || '—'}</td>
                                <td>{v.lead_time_days || '—'} days</td>
                                <td>
                                    <button className="btn btn-sm btn-danger" onClick={() => handleDeleteVendor(v.id)}>✕</button>
                                </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                  </table>
              </div>
          </div>
        )}

        {/* ========== PRODUCTS ========== */}
        {currentNav === 'products' && (
          <div id="products" className="screen active">
              <div className="page-title"><span>📦</span> Product Management</div>
              <div className="form-section">
                  <h3>➕ Add Product</h3>
                  <form id="product-form" onSubmit={handleAddProduct}>
                      <div className="form-grid">
                          <div className="form-group"><label>Product Name *</label><input name="product_name" required placeholder="e.g. Laptop" /></div>
                          <div className="form-group"><label>Category</label><input name="category" placeholder="e.g. Electronics" /></div>
                          <div className="form-group"><label>Unit Price ($)</label><input name="unit_price" type="number" step="0.01" min="0" placeholder="99.99" /></div>
                          <div className="form-group"><label>Safety Stock</label><input name="safety_stock" type="number" min="0" placeholder="20" /></div>
                          <div className="form-group">
                            <label>Vendor</label>
                            <select name="vendor_id" className="vendor-select">
                              <option value="">Select Vendor</option>
                              {vendors.map(v => <option key={v.id} value={v.id}>{v.vendor_name}</option>)}
                            </select>
                          </div>
                      </div>
                      <div className="form-actions"><button type="submit" className="btn btn-primary">💾 Save Product</button></div>
                  </form>
              </div>
              <div className="table-section">
                  <div className="table-header">📋 Product List</div>
                  <table>
                      <thead><tr><th>Name</th><th>Category</th><th>Price</th><th>Safety Stock</th><th>Vendor</th><th>Actions</th></tr></thead>
                      <tbody>
                        {products.length === 0 ? (
                          <tr><td colSpan={6} className="empty-state">No products added yet.</td></tr>
                        ) : (
                          products.map(p => (
                            <tr key={p.id}>
                                <td>{p.product_name}</td><td>{p.category || '—'}</td>
                                <td>${parseFloat(p.unit_price).toFixed(2)}</td><td>{p.safety_stock}</td>
                                <td>{p.vendor_name || '—'}</td>
                                <td><button className="btn btn-sm btn-danger" onClick={() => handleDeleteProduct(p.id)}>✕</button></td>
                            </tr>
                          ))
                        )}
                      </tbody>
                  </table>
              </div>
          </div>
        )}

        {/* ========== INVENTORY ========== */}
        {currentNav === 'inventory' && (
          <div id="inventory" className="screen active">
              <div className="page-title"><span>🗄️</span> Inventory Management</div>
              <div className="table-section">
                  <div className="table-header">📋 Stock Levels — Update stock directly</div>
                  <table>
                      <thead><tr><th>Product</th><th>Current Stock</th><th>Adjust</th></tr></thead>
                      <tbody>
                        {inventory.length === 0 ? (
                           <tr><td colSpan={3} className="empty-state">No inventory records.</td></tr>
                        ) : (
                          inventory.map(inv => (
                            <tr key={inv.id}>
                                <td>{inv.product_name}</td>
                                <td>{inv.current_stock}</td>
                                <td>
                                    <input 
                                      type="number" 
                                      value={stockUpdates[inv.id] ?? inv.current_stock} 
                                      style={{width: '80px'}} 
                                      onChange={(e) => setStockUpdates({...stockUpdates, [inv.id]: e.target.value})}
                                    />
                                    <button className="btn btn-sm btn-primary" onClick={() => handleUpdateStock(inv.id)}>Update</button>
                                </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                  </table>
              </div>
          </div>
        )}

        {/* ========== SALES ========== */}
        {currentNav === 'sales' && (
          <div id="sales" className="screen active">
              <div className="page-title"><span>💰</span> Sales</div>
              <div className="form-section">
                  <h3>➕ Record Sale</h3>
                  <div id="sale-items-container">
                    {saleItems.map((item, idx) => (
                      <div className="sale-item-row" key={idx}>
                          <select 
                            value={item.product_id}
                            onChange={(e) => handleSaleItemChange(idx, 'product_id', e.target.value)} 
                            className="product-select"
                          >
                              <option value="">Product</option>
                              {products.map(p => <option key={p.id} value={p.id}>{p.product_name} (${p.unit_price})</option>)}
                          </select>
                          <input 
                            type="number" min="1" placeholder="Qty" style={{width: '80px'}}
                            value={item.quantity}
                            onChange={(e) => handleSaleItemChange(idx, 'quantity', e.target.value)}
                          />
                          <button className="btn btn-sm btn-danger" onClick={() => handleRemoveSaleRow(idx)}>✕</button>
                      </div>
                    ))}
                  </div>
                  <div className="form-actions">
                      <button type="button" className="btn btn-outline" onClick={handleAddSaleRow}>+ Add Item</button>
                      <button type="button" className="btn btn-primary" onClick={handleSubmitSale}>💾 Submit Sale</button>
                  </div>
              </div>
              <div className="table-section">
                  <div className="table-header">📋 Sales History</div>
                  <table>
                      <thead><tr><th>Sale #</th><th>Date</th><th>Items</th><th>Total</th><th>Actions</th></tr></thead>
                      <tbody>
                        {sales.length === 0 ? (
                          <tr><td colSpan={5} className="empty-state">No sales recorded yet.</td></tr>
                        ) : (
                          sales.map(s => {
                            const details = (s.items || []).map((i: any) => `${i.product_name || '?'} × ${i.quantity}`).join(', ');
                            return (
                              <tr key={s.id}>
                                  <td>#{s.id}</td>
                                  <td>{new Date(s.sale_date).toLocaleDateString()}</td>
                                  <td>{details}</td>
                                  <td>${parseFloat(s.total_amount).toFixed(2)}</td>
                                  <td><button className="btn btn-sm btn-danger" onClick={() => handleDeleteSale(s.id)}>✕</button></td>
                              </tr>
                            )
                          })
                        )}
                      </tbody>
                  </table>
              </div>
          </div>
        )}

        {/* ========== PURCHASE ORDERS ========== */}
        {currentNav === 'purchase_orders' && (
          <div id="purchase_orders" className="screen active">
              <div className="page-title"><span>📋</span> Purchase Orders</div>
              <div className="form-section">
                  <h3>➕ Create Purchase Order</h3>
                  <form id="po-form" onSubmit={handleSubmitPO}>
                      <div className="form-grid">
                          <div className="form-group">
                            <label>Vendor *</label>
                            <select name="vendor_id" className="vendor-select" required>
                              <option value="">Select Vendor</option>
                              {vendors.map(v => <option key={v.id} value={v.id}>{v.vendor_name}</option>)}
                            </select>
                          </div>
                          <div className="form-group"><label>Expected Delivery</label><input name="expected_delivery_date" type="date" /></div>
                      </div>
                      <div id="po-items-container" style={{marginTop: '14px'}}>
                        {poItems.map((item, idx) => (
                           <div className="sale-item-row" key={idx}>
                              <select onChange={(e) => handlePoItemChange(idx, 'product_id', e.target.value)} value={item.product_id}>
                                  <option value="">Product</option>
                                  {products.map(p => <option key={p.id} value={p.id}>{p.product_name} (${p.unit_price})</option>)}
                              </select>
                              <input type="number" min="1" placeholder="Qty" style={{width: '80px'}}
                                  value={item.quantity} onChange={(e) => handlePoItemChange(idx, 'quantity', e.target.value)} />
                              <input type="number" min="0" step="0.01" placeholder="Unit Cost" style={{width: '100px'}}
                                  value={item.unit_cost} onChange={(e) => handlePoItemChange(idx, 'unit_cost', e.target.value)} />
                              <button type="button" className="btn btn-sm btn-danger" onClick={() => handleRemovePoRow(idx)}>✕</button>
                          </div>
                        ))}
                      </div>
                      <div className="form-actions">
                          <button type="button" className="btn btn-outline" onClick={handleAddPoRow}>+ Add Item</button>
                          <button type="submit" className="btn btn-primary">💾 Submit PO</button>
                      </div>
                  </form>
              </div>
              <div className="table-section">
                  <div className="table-header">📋 Order History</div>
                  <table>
                      <thead><tr><th>PO #</th><th>Vendor</th><th>Date</th><th>Items</th><th>Status</th><th>Actions</th></tr></thead>
                      <tbody>
                        {purchaseOrders.length === 0 ? (
                           <tr><td colSpan={6} className="empty-state">No purchase orders yet.</td></tr>
                        ) : (
                          purchaseOrders.map(po => {
                            const details = (po.items || []).map((i: any) => `${i.product_name || '?'} × ${i.quantity}`).join(', ');
                            const badgeClass = po.status === 'Delivered' ? 'badge-delivered' : po.status === 'Ordered' ? 'badge-ordered' : 'badge-pending';
                            return (
                              <tr key={po.id}>
                                  <td>#PO{String(po.id).padStart(3,'0')}</td>
                                  <td>{po.vendor_name || '—'}</td>
                                  <td>{new Date(po.order_date).toLocaleDateString()}</td>
                                  <td>{details}</td>
                                  <td><span className={`badge ${badgeClass}`}>{po.status}</span></td>
                                  <td>
                                      {po.status === 'Pending' && <button className="btn btn-sm btn-outline" onClick={() => handleMarkPO(po.id, 'Ordered')}>Mark Ordered</button>}
                                      {po.status === 'Ordered' && <button className="btn btn-sm btn-primary" onClick={() => handleReceivePO(po.id)}>Receive</button>}
                                      <button className="btn btn-sm btn-danger" onClick={() => handleDeletePO(po.id)}>✕</button>
                                  </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                  </table>
              </div>
          </div>
        )}

      </div>

      <div id="toast" className={`toast ${showToast ? 'show' : ''}`}>{toastMsg}</div>
    </>
  );
}
