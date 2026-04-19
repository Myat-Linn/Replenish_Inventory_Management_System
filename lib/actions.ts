'use server'

import pool from './db';
import { revalidatePath } from 'next/cache';

// Helper to fix Next.js "Only plain objects can be passed..." error 
// mysql2 returns RowDataPacket with null prototypes
function toPlainDev(obj: any) {
  return JSON.parse(JSON.stringify(obj));
}

// --- Vendors ---
export async function getVendors() {
  const [rows] = await pool.query('SELECT * FROM vendors ORDER BY id DESC');
  return toPlainDev(rows);
}

export async function addVendor(data: any) {
  const { vendor_name, contact_name, phone, email, address, lead_time_days } = data;
  const [result] = await pool.query(
    'INSERT INTO vendors (vendor_name, contact_name, phone, email, address, lead_time_days) VALUES (?, ?, ?, ?, ?, ?)',
    [vendor_name, contact_name, phone, email, address, lead_time_days]
  );
  revalidatePath('/');
  return toPlainDev(result);
}

export async function deleteVendor(id: number) {
  await pool.query('DELETE FROM vendors WHERE id = ?', [id]);
  revalidatePath('/');
}

// --- Products ---
export async function getProducts() {
  const [rows] = await pool.query(`
    SELECT p.*, v.vendor_name 
    FROM products p 
    LEFT JOIN vendors v ON p.vendor_id = v.id 
    ORDER BY p.id DESC
  `);
  return toPlainDev(rows);
}

export async function addProduct(data: any) {
  const { product_name, category, unit_price, safety_stock, vendor_id } = data;
  
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [result] : any = await connection.query(
      'INSERT INTO products (product_name, category, unit_price, safety_stock, vendor_id) VALUES (?, ?, ?, ?, ?)',
      [product_name, category, unit_price, safety_stock, vendor_id]
    );
    
    // Auto-create inventory entry
    await connection.query(
      'INSERT INTO inventory (product_id, current_stock) VALUES (?, 0)',
      [result.insertId]
    );

    await connection.commit();
    revalidatePath('/');
    return toPlainDev(result);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function deleteProduct(id: number) {
  await pool.query('DELETE FROM products WHERE id = ?', [id]);
  revalidatePath('/');
}

// --- Inventory ---
export async function getInventory() {
  const [rows] = await pool.query(`
    SELECT i.*, p.product_name, p.safety_stock 
    FROM inventory i 
    JOIN products p ON i.product_id = p.id
    ORDER BY p.product_name ASC
  `);
  return toPlainDev(rows);
}

export async function updateStock(invId: number, current_stock: number) {
  await pool.query('UPDATE inventory SET current_stock = ? WHERE id = ?', [current_stock, invId]);
  revalidatePath('/');
}

// --- Sales ---
export async function getSales() {
  const [salesRows] = await pool.query('SELECT * FROM sales ORDER BY id DESC');
  const [itemsRows] : any = await pool.query(`
    SELECT si.*, p.product_name 
    FROM sale_items si 
    JOIN products p ON si.product_id = p.id
  `);
  
  const result = (salesRows as any[]).map(sale => ({
    ...sale,
    items: itemsRows.filter((i: any) => i.sale_id === sale.id)
  }));
  return toPlainDev(result);
}

export async function submitSale(items: any[]) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    let totalAmount = 0;
    
    for (const item of items) {
      const [product] : any = await connection.query('SELECT unit_price FROM products WHERE id = ?', [item.product_id]);
      if (product.length > 0) {
        const price = parseFloat(product[0].unit_price);
        item.unit_price = price;
        totalAmount += price * item.quantity;
      }
    }

    const [saleResult] : any = await connection.query(
      'INSERT INTO sales (total_amount) VALUES (?)',
      [totalAmount]
    );
    const saleId = saleResult.insertId;

    for (const item of items) {
      await connection.query(
        'INSERT INTO sale_items (sale_id, product_id, quantity, unit_price) VALUES (?, ?, ?, ?)',
        [saleId, item.product_id, item.quantity, item.unit_price]
      );
      
      await connection.query(
        'UPDATE inventory SET current_stock = GREATEST(0, current_stock - ?) WHERE product_id = ?',
        [item.quantity, item.product_id]
      );
    }

    await connection.commit();
    revalidatePath('/');
    return toPlainDev(saleId);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function deleteSale(id: number) {
  await pool.query('DELETE FROM sales WHERE id = ?', [id]);
  revalidatePath('/');
}

// --- Purchase Orders ---
export async function getPurchaseOrders() {
  const [poRows] = await pool.query(`
    SELECT po.*, v.vendor_name 
    FROM purchase_orders po 
    JOIN vendors v ON po.vendor_id = v.id 
    ORDER BY po.id DESC
  `);
  const [itemsRows] : any = await pool.query(`
    SELECT poi.*, p.product_name 
    FROM purchase_order_items poi 
    JOIN products p ON poi.product_id = p.id
  `);

  const result = (poRows as any[]).map(po => ({
    ...po,
    items: itemsRows.filter((i: any) => i.po_id === po.id)
  }));
  return toPlainDev(result);
}

export async function submitPO(data: any, items: any[]) {
  const { vendor_id, expected_delivery_date } = data;
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [poResult] : any = await connection.query(
      'INSERT INTO purchase_orders (vendor_id, expected_delivery_date) VALUES (?, ?)',
      [vendor_id, expected_delivery_date || null]
    );
    const poId = poResult.insertId;

    for (const item of items) {
      await connection.query(
        'INSERT INTO purchase_order_items (po_id, product_id, quantity, unit_cost) VALUES (?, ?, ?, ?)',
        [poId, item.product_id, item.quantity, item.unit_cost]
      );
    }

    await connection.commit();
    revalidatePath('/');
    return toPlainDev(poId);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function markPO(id: number, status: string) {
  await pool.query('UPDATE purchase_orders SET status = ? WHERE id = ?', [status, id]);
  revalidatePath('/');
}

export async function receivePO(id: number) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    await connection.query(
      'UPDATE purchase_orders SET status = ?, actual_delivery_date = CURRENT_TIMESTAMP WHERE id = ?',
      ['Delivered', id]
    );

    // Increase inventory
    const [items] : any = await connection.query('SELECT product_id, quantity FROM purchase_order_items WHERE po_id = ?', [id]);
    for (const item of items) {
      await connection.query(
        'UPDATE inventory SET current_stock = current_stock + ? WHERE product_id = ?',
        [item.quantity, item.product_id]
      );
    }

    await connection.commit();
    revalidatePath('/');
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function deletePO(id: number) {
  await pool.query('DELETE FROM purchase_orders WHERE id = ?', [id]);
  revalidatePath('/');
}

// --- Dashboard Seed ---
export async function seedIfEmpty() {
  const [rows] : any = await pool.query('SELECT COUNT(*) as count FROM vendors');
  if (rows[0].count > 0) return; // Already seeded

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [v1] : any = await connection.query(`INSERT INTO vendors (vendor_name, contact_name, phone, email, address, lead_time_days) VALUES ('TechParts Co.', 'John Smith', '555-0101', 'john@techparts.com', '123 Tech Ave', 5)`);
    const [v2] : any = await connection.query(`INSERT INTO vendors (vendor_name, contact_name, phone, email, address, lead_time_days) VALUES ('Global Supplies', 'Jane Doe', '555-0202', 'jane@global.com', '456 Supply Rd', 7)`);

    const vendorId1 = v1.insertId;
    const vendorId2 = v2.insertId;

    const [p1] : any = await connection.query(`INSERT INTO products (product_name, category, unit_price, safety_stock, vendor_id) VALUES ('Laptop', 'Electronics', 899.99, 40, ?)`, [vendorId1]);
    const [p2] : any = await connection.query(`INSERT INTO products (product_name, category, unit_price, safety_stock, vendor_id) VALUES ('Wireless Mouse', 'Accessories', 29.99, 30, ?)`, [vendorId1]);
    const [p3] : any = await connection.query(`INSERT INTO products (product_name, category, unit_price, safety_stock, vendor_id) VALUES ('Mechanical Keyboard', 'Accessories', 79.99, 20, ?)`, [vendorId2]);

    await connection.query(`INSERT INTO inventory (product_id, current_stock) VALUES (?, 50)`, [p1.insertId]);
    await connection.query(`INSERT INTO inventory (product_id, current_stock) VALUES (?, 120)`, [p2.insertId]);
    await connection.query(`INSERT INTO inventory (product_id, current_stock) VALUES (?, 10)`, [p3.insertId]);

    await connection.commit();
    revalidatePath('/');
  } catch(error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
