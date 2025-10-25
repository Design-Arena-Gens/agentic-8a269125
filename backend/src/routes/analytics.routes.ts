import express from 'express';
import pool from '../config/database';
import { authenticate, AuthRequest } from '../middleware/auth.middleware';

const router = express.Router();

router.use(authenticate);

router.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    const { startDate, endDate } = req.query;
    
    const salesResult = await pool.query(
      `SELECT 
        COUNT(*) as total_orders,
        SUM(total_amount) as total_revenue,
        AVG(total_amount) as avg_order_value,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_orders
       FROM orders 
       WHERE organization_id = $1 
       AND created_at >= $2 AND created_at <= $3`,
      [organizationId, startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), endDate || new Date()]
    );
    
    const topProductsResult = await pool.query(
      `SELECT p.name, SUM(oi.quantity) as quantity_sold, SUM(oi.total_price) as revenue
       FROM order_items oi
       INNER JOIN products p ON oi.product_id = p.id
       INNER JOIN orders o ON oi.order_id = o.id
       WHERE o.organization_id = $1 AND o.created_at >= $2 AND o.created_at <= $3
       GROUP BY p.id, p.name
       ORDER BY revenue DESC
       LIMIT 10`,
      [organizationId, startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), endDate || new Date()]
    );
    
    const dailySalesResult = await pool.query(
      `SELECT DATE(created_at) as date, COUNT(*) as orders, SUM(total_amount) as revenue
       FROM orders
       WHERE organization_id = $1 AND created_at >= $2 AND created_at <= $3
       GROUP BY DATE(created_at)
       ORDER BY date`,
      [organizationId, startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), endDate || new Date()]
    );
    
    const lowStockResult = await pool.query(
      `SELECT name, stock_quantity, low_stock_threshold
       FROM products
       WHERE organization_id = $1 AND stock_quantity <= low_stock_threshold AND is_active = true
       ORDER BY stock_quantity
       LIMIT 10`,
      [organizationId]
    );
    
    res.json({
      summary: salesResult.rows[0],
      topProducts: topProductsResult.rows,
      dailySales: dailySalesResult.rows,
      lowStock: lowStockResult.rows
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/reports/sales', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    const { startDate, endDate, groupBy } = req.query;
    
    let dateFormat = 'YYYY-MM-DD';
    if (groupBy === 'month') dateFormat = 'YYYY-MM';
    if (groupBy === 'year') dateFormat = 'YYYY';
    
    const result = await pool.query(
      `SELECT 
        TO_CHAR(created_at, $1) as period,
        COUNT(*) as orders,
        SUM(total_amount) as revenue,
        SUM(subtotal - (SELECT SUM(cost_price * quantity) FROM order_items WHERE order_id = orders.id)) as profit
       FROM orders
       WHERE organization_id = $2 AND created_at >= $3 AND created_at <= $4
       GROUP BY period
       ORDER BY period`,
      [dateFormat, organizationId, startDate, endDate]
    );
    
    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/reports/staff', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    const { startDate, endDate } = req.query;
    
    const result = await pool.query(
      `SELECT 
        u.name,
        COUNT(o.id) as total_orders,
        SUM(o.total_amount) as total_sales
       FROM users u
       LEFT JOIN orders o ON u.id = o.user_id AND o.created_at >= $2 AND o.created_at <= $3
       WHERE u.organization_id = $1
       GROUP BY u.id, u.name
       ORDER BY total_sales DESC`,
      [organizationId, startDate, endDate]
    );
    
    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
