import express from 'express';
import pool from '../config/database';
import { authenticate, AuthRequest } from '../middleware/auth.middleware';

const router = express.Router();

router.use(authenticate);

router.get('/', async (req: AuthRequest, res) => {
  try {
    const { storeId } = req.user!;
    
    const result = await pool.query(
      'SELECT * FROM tables WHERE store_id = $1 ORDER BY table_number',
      [storeId]
    );
    
    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req: AuthRequest, res) => {
  try {
    const { storeId } = req.user!;
    const { table_number, capacity, position_x, position_y } = req.body;
    
    const result = await pool.query(
      'INSERT INTO tables (store_id, table_number, capacity, position_x, position_y) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [storeId, table_number, capacity, position_x, position_y]
    );
    
    res.status(201).json(result.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/:id/status', async (req: AuthRequest, res) => {
  try {
    const { storeId } = req.user!;
    const { id } = req.params;
    const { status } = req.body;
    
    const result = await pool.query(
      'UPDATE tables SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 AND store_id = $3 RETURNING *',
      [status, id, storeId]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Table not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
