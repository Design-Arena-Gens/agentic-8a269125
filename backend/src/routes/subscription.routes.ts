import express from 'express';
import pool from '../config/database';
import { authenticate, AuthRequest } from '../middleware/auth.middleware';

const router = express.Router();

router.use(authenticate);

router.get('/status', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    
    const result = await pool.query(
      'SELECT subscription_plan, subscription_status, subscription_expires_at FROM organizations WHERE id = $1',
      [organizationId]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Organization not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/upgrade', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    const { plan } = req.body;
    
    const expiresAt = new Date();
    expiresAt.setMonth(expiresAt.getMonth() + 1);
    
    const result = await pool.query(
      'UPDATE organizations SET subscription_plan = $1, subscription_status = $2, subscription_expires_at = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $4 RETURNING *',
      [plan, 'active', expiresAt, organizationId]
    );
    
    res.json(result.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
