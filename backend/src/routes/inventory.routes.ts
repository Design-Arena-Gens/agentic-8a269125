import express from 'express';
import pool from '../config/database';
import { authenticate, AuthRequest } from '../middleware/auth.middleware';

const router = express.Router();

router.use(authenticate);

router.get('/low-stock', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    
    const result = await pool.query(
      `SELECT * FROM products 
       WHERE organization_id = $1 AND stock_quantity <= low_stock_threshold AND is_active = true
       ORDER BY stock_quantity`,
      [organizationId]
    );
    
    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/adjust', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    const { product_id, quantity, type } = req.body;
    
    const adjustment = type === 'add' ? quantity : -quantity;
    
    const result = await pool.query(
      'UPDATE products SET stock_quantity = stock_quantity + $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 AND organization_id = $3 RETURNING *',
      [adjustment, product_id, organizationId]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
