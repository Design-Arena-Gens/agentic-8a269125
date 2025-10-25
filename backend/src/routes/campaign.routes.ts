import express from 'express';
import pool from '../config/database';
import { authenticate, AuthRequest } from '../middleware/auth.middleware';

const router = express.Router();

router.use(authenticate);

router.get('/', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    
    const result = await pool.query(
      'SELECT * FROM campaigns WHERE organization_id = $1 ORDER BY created_at DESC',
      [organizationId]
    );
    
    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    const { name, type, channel, message, target_segment, scheduled_at } = req.body;
    
    const result = await pool.query(
      'INSERT INTO campaigns (organization_id, name, type, channel, message, target_segment, scheduled_at, status) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *',
      [organizationId, name, type, channel, message, target_segment, scheduled_at, 'scheduled']
    );
    
    res.status(201).json(result.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
