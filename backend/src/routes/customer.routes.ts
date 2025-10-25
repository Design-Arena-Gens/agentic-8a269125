import express from 'express';
import pool from '../config/database';
import { authenticate, AuthRequest } from '../middleware/auth.middleware';

const router = express.Router();

router.use(authenticate);

router.get('/', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    const { search, segment } = req.query;
    
    let query = 'SELECT * FROM customers WHERE organization_id = $1';
    const params: any[] = [organizationId];
    
    if (search) {
      query += ` AND (name ILIKE $${params.length + 1} OR email ILIKE $${params.length + 1} OR phone ILIKE $${params.length + 1})`;
      params.push(`%${search}%`);
    }
    
    if (segment) {
      query += ` AND segment = $${params.length + 1}`;
      params.push(segment);
    }
    
    query += ' ORDER BY created_at DESC';
    
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    const { name, email, phone, address, birthday, anniversary, notes } = req.body;
    
    const result = await pool.query(
      'INSERT INTO customers (organization_id, name, email, phone, address, birthday, anniversary, notes) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *',
      [organizationId, name, email, phone, address, birthday, anniversary, notes]
    );
    
    res.status(201).json(result.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/:id', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    const { id } = req.params;
    const { name, email, phone, address, birthday, anniversary, notes } = req.body;
    
    const result = await pool.query(
      'UPDATE customers SET name = $1, email = $2, phone = $3, address = $4, birthday = $5, anniversary = $6, notes = $7, updated_at = CURRENT_TIMESTAMP WHERE id = $8 AND organization_id = $9 RETURNING *',
      [name, email, phone, address, birthday, anniversary, notes, id, organizationId]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Customer not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
