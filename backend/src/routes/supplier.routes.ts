import express from 'express';
import pool from '../config/database';
import { authenticate, AuthRequest } from '../middleware/auth.middleware';

const router = express.Router();

router.use(authenticate);

router.get('/', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    
    const result = await pool.query(
      'SELECT * FROM suppliers WHERE organization_id = $1 ORDER BY name',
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
    const { name, contact_person, email, phone, address, gstin } = req.body;
    
    const result = await pool.query(
      'INSERT INTO suppliers (organization_id, name, contact_person, email, phone, address, gstin) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *',
      [organizationId, name, contact_person, email, phone, address, gstin]
    );
    
    res.status(201).json(result.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
