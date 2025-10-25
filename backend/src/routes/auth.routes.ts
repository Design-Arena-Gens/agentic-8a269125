import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from '../config/database';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

router.post('/register', async (req, res) => {
  try {
    const { email, password, name, organizationName, businessType } = req.body;
    
    const hashedPassword = await bcrypt.hash(password, 10);
    
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      
      const orgResult = await client.query(
        'INSERT INTO organizations (name, business_type) VALUES ($1, $2) RETURNING id',
        [organizationName, businessType]
      );
      const organizationId = orgResult.rows[0].id;
      
      const storeResult = await client.query(
        'INSERT INTO stores (organization_id, name) VALUES ($1, $2) RETURNING id',
        [organizationId, organizationName]
      );
      const storeId = storeResult.rows[0].id;
      
      const userResult = await client.query(
        'INSERT INTO users (organization_id, store_id, email, password, name, role) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, email, name, role',
        [organizationId, storeId, email, hashedPassword, name, 'admin']
      );
      
      await client.query('COMMIT');
      
      const user = userResult.rows[0];
      const token = jwt.sign(
        { id: user.id, email: user.email, organizationId, storeId, role: user.role },
        JWT_SECRET,
        { expiresIn: '7d' }
      );
      
      res.status(201).json({ token, user: { id: user.id, email: user.email, name: user.name, role: user.role } });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Registration error:', error);
    res.status(500).json({ error: error.message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    const result = await pool.query(
      'SELECT id, email, password, name, role, organization_id, store_id FROM users WHERE email = $1 AND is_active = true',
      [email]
    );
    
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    const user = result.rows[0];
    const isValidPassword = await bcrypt.compare(password, user.password);
    
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    const token = jwt.sign(
      { id: user.id, email: user.email, organizationId: user.organization_id, storeId: user.store_id, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );
    
    res.json({ 
      token, 
      user: { 
        id: user.id, 
        email: user.email, 
        name: user.name, 
        role: user.role,
        organizationId: user.organization_id,
        storeId: user.store_id
      } 
    });
  } catch (error: any) {
    console.error('Login error:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
