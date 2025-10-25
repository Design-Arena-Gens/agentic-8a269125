import express from 'express';
import pool from '../config/database';
import { authenticate, AuthRequest } from '../middleware/auth.middleware';

const router = express.Router();

router.use(authenticate);

router.get('/', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    const { status, startDate, endDate, orderType } = req.query;
    
    let query = `
      SELECT o.*, u.name as user_name, t.table_number, c.name as customer_name
      FROM orders o
      LEFT JOIN users u ON o.user_id = u.id
      LEFT JOIN tables t ON o.table_id = t.id
      LEFT JOIN customers c ON o.customer_id = c.id
      WHERE o.organization_id = $1
    `;
    const params: any[] = [organizationId];
    
    if (status) {
      query += ` AND o.status = $${params.length + 1}`;
      params.push(status);
    }
    
    if (orderType) {
      query += ` AND o.order_type = $${params.length + 1}`;
      params.push(orderType);
    }
    
    if (startDate) {
      query += ` AND o.created_at >= $${params.length + 1}`;
      params.push(startDate);
    }
    
    if (endDate) {
      query += ` AND o.created_at <= $${params.length + 1}`;
      params.push(endDate);
    }
    
    query += ' ORDER BY o.created_at DESC LIMIT 100';
    
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    const { id } = req.params;
    
    const orderResult = await pool.query(
      `SELECT o.*, u.name as user_name, t.table_number, c.name as customer_name
       FROM orders o
       LEFT JOIN users u ON o.user_id = u.id
       LEFT JOIN tables t ON o.table_id = t.id
       LEFT JOIN customers c ON o.customer_id = c.id
       WHERE o.id = $1 AND o.organization_id = $2`,
      [id, organizationId]
    );
    
    if (orderResult.rows.length === 0) {
      return res.status(404).json({ error: 'Order not found' });
    }
    
    const itemsResult = await pool.query(
      `SELECT oi.*, 
        (SELECT json_agg(json_build_object('id', oia.id, 'name', oia.name, 'price', oia.price))
         FROM order_item_addons oia WHERE oia.order_item_id = oi.id) as addons
       FROM order_items oi
       WHERE oi.order_id = $1`,
      [id]
    );
    
    const paymentsResult = await pool.query(
      'SELECT * FROM payments WHERE order_id = $1',
      [id]
    );
    
    res.json({
      ...orderResult.rows[0],
      items: itemsResult.rows,
      payments: paymentsResult.rows
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req: AuthRequest, res) => {
  try {
    const { organizationId, storeId, id: userId } = req.user!;
    const { table_id, customer_id, order_type, items, discount_amount, notes, payments } = req.body;
    
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      
      const orderNumber = `ORD-${Date.now()}`;
      
      let subtotal = 0;
      let taxAmount = 0;
      
      for (const item of items) {
        const itemTotal = item.quantity * item.unit_price;
        subtotal += itemTotal;
        taxAmount += (itemTotal * (item.tax_rate || 0)) / 100;
      }
      
      const totalAmount = subtotal + taxAmount - (discount_amount || 0);
      
      const orderResult = await client.query(
        `INSERT INTO orders (organization_id, store_id, table_id, customer_id, user_id, order_number, order_type, status, subtotal, tax_amount, discount_amount, total_amount, payment_status, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING *`,
        [organizationId, storeId, table_id, customer_id, userId, orderNumber, order_type, 'pending', subtotal, taxAmount, discount_amount || 0, totalAmount, 'pending', notes]
      );
      
      const order = orderResult.rows[0];
      
      for (const item of items) {
        const itemTotal = item.quantity * item.unit_price - (item.discount_amount || 0);
        
        const itemResult = await client.query(
          `INSERT INTO order_items (order_id, product_id, variant_id, name, quantity, unit_price, tax_rate, discount_amount, total_price, notes)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
          [order.id, item.product_id, item.variant_id, item.name, item.quantity, item.unit_price, item.tax_rate || 0, item.discount_amount || 0, itemTotal, item.notes]
        );
        
        if (item.addons && item.addons.length > 0) {
          for (const addon of item.addons) {
            await client.query(
              'INSERT INTO order_item_addons (order_item_id, addon_id, name, price) VALUES ($1, $2, $3, $4)',
              [itemResult.rows[0].id, addon.id, addon.name, addon.price]
            );
          }
        }
        
        if (item.product_id) {
          await client.query(
            'UPDATE products SET stock_quantity = stock_quantity - $1 WHERE id = $2',
            [item.quantity, item.product_id]
          );
        }
      }
      
      if (payments && payments.length > 0) {
        for (const payment of payments) {
          await client.query(
            'INSERT INTO payments (order_id, payment_method, amount, transaction_id, status) VALUES ($1, $2, $3, $4, $5)',
            [order.id, payment.method, payment.amount, payment.transaction_id, 'completed']
          );
        }
        
        await client.query(
          'UPDATE orders SET payment_status = $1 WHERE id = $2',
          ['paid', order.id]
        );
      }
      
      if (table_id) {
        await client.query(
          'UPDATE tables SET status = $1 WHERE id = $2',
          ['occupied', table_id]
        );
      }
      
      await client.query('COMMIT');
      res.status(201).json(order);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/:id/status', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    const { id } = req.params;
    const { status } = req.body;
    
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      
      const result = await client.query(
        'UPDATE orders SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 AND organization_id = $3 RETURNING *',
        [status, id, organizationId]
      );
      
      if (result.rows.length === 0) {
        throw new Error('Order not found');
      }
      
      if (status === 'completed') {
        await client.query(
          'UPDATE orders SET completed_at = CURRENT_TIMESTAMP WHERE id = $1',
          [id]
        );
        
        const order = result.rows[0];
        if (order.table_id) {
          await client.query(
            'UPDATE tables SET status = $1 WHERE id = $2',
            ['available', order.table_id]
          );
        }
      }
      
      await client.query('COMMIT');
      res.json(result.rows[0]);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/:id/items/:itemId/status', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    const { id, itemId } = req.params;
    const { status } = req.body;
    
    const result = await pool.query(
      `UPDATE order_items SET status = $1 
       WHERE id = $2 AND order_id IN (SELECT id FROM orders WHERE id = $3 AND organization_id = $4)
       RETURNING *`,
      [status, itemId, id, organizationId]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Order item not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
