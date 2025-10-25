import express from 'express';
import pool from '../config/database';
import { authenticate, AuthRequest } from '../middleware/auth.middleware';

const router = express.Router();

router.use(authenticate);

router.get('/insights', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    
    const insights = [];
    
    const lowStockResult = await pool.query(
      `SELECT COUNT(*) as count FROM products 
       WHERE organization_id = $1 AND stock_quantity <= low_stock_threshold AND is_active = true`,
      [organizationId]
    );
    
    if (lowStockResult.rows[0].count > 0) {
      insights.push({
        type: 'inventory',
        title: 'Low Stock Alert',
        description: `${lowStockResult.rows[0].count} products are running low on stock. Consider restocking soon.`,
        priority: 'high'
      });
    }
    
    const slowMovingResult = await pool.query(
      `SELECT p.name, p.stock_quantity
       FROM products p
       WHERE p.organization_id = $1 
       AND p.is_active = true
       AND p.id NOT IN (
         SELECT DISTINCT product_id FROM order_items oi
         INNER JOIN orders o ON oi.order_id = o.id
         WHERE o.created_at >= NOW() - INTERVAL '30 days'
       )
       AND p.stock_quantity > 0
       LIMIT 5`,
      [organizationId]
    );
    
    if (slowMovingResult.rows.length > 0) {
      insights.push({
        type: 'inventory',
        title: 'Slow-Moving Stock Detected',
        description: `${slowMovingResult.rows.length} products haven't sold in the last 30 days. Consider promotions or discounts.`,
        priority: 'medium',
        data: slowMovingResult.rows
      });
    }
    
    const peakHoursResult = await pool.query(
      `SELECT EXTRACT(HOUR FROM created_at) as hour, COUNT(*) as orders
       FROM orders
       WHERE organization_id = $1 AND created_at >= NOW() - INTERVAL '7 days'
       GROUP BY hour
       ORDER BY orders DESC
       LIMIT 3`,
      [organizationId]
    );
    
    if (peakHoursResult.rows.length > 0) {
      const hours = peakHoursResult.rows.map(r => `${r.hour}:00`).join(', ');
      insights.push({
        type: 'operations',
        title: 'Peak Hours Identified',
        description: `Your busiest hours are: ${hours}. Ensure adequate staffing during these times.`,
        priority: 'medium',
        data: peakHoursResult.rows
      });
    }
    
    const profitMarginResult = await pool.query(
      `SELECT 
        p.name,
        p.price,
        p.cost_price,
        ((p.price - p.cost_price) / p.price * 100) as margin,
        COALESCE(SUM(oi.quantity), 0) as units_sold
       FROM products p
       LEFT JOIN order_items oi ON p.id = oi.product_id
       LEFT JOIN orders o ON oi.order_id = o.id AND o.created_at >= NOW() - INTERVAL '30 days'
       WHERE p.organization_id = $1 AND p.is_active = true AND p.cost_price > 0
       GROUP BY p.id, p.name, p.price, p.cost_price
       ORDER BY margin DESC
       LIMIT 5`,
      [organizationId]
    );
    
    if (profitMarginResult.rows.length > 0) {
      insights.push({
        type: 'profitability',
        title: 'High-Margin Products',
        description: `Focus on promoting these high-margin products to maximize profitability.`,
        priority: 'medium',
        data: profitMarginResult.rows
      });
    }
    
    const businessHealthResult = await pool.query(
      `SELECT 
        COUNT(DISTINCT CASE WHEN created_at >= NOW() - INTERVAL '7 days' THEN id END) as recent_orders,
        COUNT(DISTINCT CASE WHEN created_at >= NOW() - INTERVAL '30 days' THEN id END) as monthly_orders,
        AVG(total_amount) as avg_order_value
       FROM orders
       WHERE organization_id = $1 AND status = 'completed'`,
      [organizationId]
    );
    
    const health = businessHealthResult.rows[0];
    let healthScore = 50;
    if (health.recent_orders > 20) healthScore += 20;
    if (health.monthly_orders > 100) healthScore += 15;
    if (health.avg_order_value > 500) healthScore += 15;
    
    insights.push({
      type: 'health',
      title: 'Business Health Score',
      description: `Your current business health score is ${healthScore}/100. ${healthScore >= 70 ? 'Great job!' : 'There\'s room for improvement.'}`,
      priority: 'high',
      data: { score: healthScore, metrics: health }
    });
    
    await pool.query(
      'INSERT INTO ai_insights (organization_id, insight_type, title, description, data, priority) VALUES ($1, $2, $3, $4, $5, $6)',
      [organizationId, 'daily', 'Daily Insights Generated', 'AI-powered insights for your business', JSON.stringify(insights), 'medium']
    );
    
    res.json(insights);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/query', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    const { question } = req.body;
    
    const lowerQuestion = question.toLowerCase();
    let response = '';
    
    if (lowerQuestion.includes('most profitable') || lowerQuestion.includes('best selling')) {
      const result = await pool.query(
        `SELECT p.name, SUM(oi.total_price) as revenue, SUM(oi.quantity) as quantity
         FROM order_items oi
         INNER JOIN products p ON oi.product_id = p.id
         INNER JOIN orders o ON oi.order_id = o.id
         WHERE o.organization_id = $1 AND o.created_at >= NOW() - INTERVAL '7 days'
         GROUP BY p.id, p.name
         ORDER BY revenue DESC
         LIMIT 1`,
        [organizationId]
      );
      
      if (result.rows.length > 0) {
        response = `The most profitable product last week was "${result.rows[0].name}" with ₹${result.rows[0].revenue} in revenue from ${result.rows[0].quantity} units sold.`;
      } else {
        response = 'No sales data available for the last week.';
      }
    } else if (lowerQuestion.includes('total sales') || lowerQuestion.includes('revenue')) {
      const result = await pool.query(
        `SELECT SUM(total_amount) as revenue, COUNT(*) as orders
         FROM orders
         WHERE organization_id = $1 AND created_at >= NOW() - INTERVAL '7 days' AND status = 'completed'`,
        [organizationId]
      );
      
      response = `Last week, you had ${result.rows[0].orders} orders with total revenue of ₹${result.rows[0].revenue || 0}.`;
    } else if (lowerQuestion.includes('low stock') || lowerQuestion.includes('inventory')) {
      const result = await pool.query(
        `SELECT name, stock_quantity FROM products
         WHERE organization_id = $1 AND stock_quantity <= low_stock_threshold AND is_active = true
         LIMIT 5`,
        [organizationId]
      );
      
      if (result.rows.length > 0) {
        const items = result.rows.map(r => `${r.name} (${r.stock_quantity} left)`).join(', ');
        response = `These items are running low: ${items}`;
      } else {
        response = 'All products are well-stocked!';
      }
    } else {
      response = 'I can help you with questions about sales, revenue, inventory, and product performance. Try asking "What was the most profitable product last week?" or "Show me low stock items".';
    }
    
    res.json({ question, response });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
