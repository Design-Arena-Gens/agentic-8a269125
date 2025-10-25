import express from 'express';
import pool from '../config/database';
import { authenticate, AuthRequest } from '../middleware/auth.middleware';

const router = express.Router();

router.use(authenticate);

router.get('/', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    const { category, search } = req.query;
    
    let query = `
      SELECT p.*, c.name as category_name,
        (SELECT COUNT(*) FROM product_variants WHERE product_id = p.id) as variant_count
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.organization_id = $1 AND p.is_active = true
    `;
    const params: any[] = [organizationId];
    
    if (category) {
      query += ` AND p.category_id = $${params.length + 1}`;
      params.push(category);
    }
    
    if (search) {
      query += ` AND (p.name ILIKE $${params.length + 1} OR p.sku ILIKE $${params.length + 1} OR p.barcode ILIKE $${params.length + 1})`;
      params.push(`%${search}%`);
    }
    
    query += ' ORDER BY p.name';
    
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
    
    const result = await pool.query(
      'SELECT * FROM products WHERE id = $1 AND organization_id = $2',
      [id, organizationId]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }
    
    const variantsResult = await pool.query(
      'SELECT * FROM product_variants WHERE product_id = $1 AND is_active = true',
      [id]
    );
    
    const addonsResult = await pool.query(
      `SELECT a.* FROM addons a
       INNER JOIN product_addons pa ON a.id = pa.addon_id
       WHERE pa.product_id = $1 AND a.is_active = true`,
      [id]
    );
    
    res.json({
      ...result.rows[0],
      variants: variantsResult.rows,
      addons: addonsResult.rows
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    const { name, description, sku, barcode, price, cost_price, tax_rate, stock_quantity, low_stock_threshold, category_id, image_url, has_variants, variants, addons } = req.body;
    
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      
      const result = await client.query(
        `INSERT INTO products (organization_id, category_id, name, description, sku, barcode, price, cost_price, tax_rate, stock_quantity, low_stock_threshold, image_url, has_variants)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *`,
        [organizationId, category_id, name, description, sku, barcode, price, cost_price, tax_rate, stock_quantity, low_stock_threshold, image_url, has_variants]
      );
      
      const product = result.rows[0];
      
      if (variants && variants.length > 0) {
        for (const variant of variants) {
          await client.query(
            'INSERT INTO product_variants (product_id, name, sku, barcode, price, cost_price, stock_quantity) VALUES ($1, $2, $3, $4, $5, $6, $7)',
            [product.id, variant.name, variant.sku, variant.barcode, variant.price, variant.cost_price, variant.stock_quantity]
          );
        }
      }
      
      if (addons && addons.length > 0) {
        for (const addonId of addons) {
          await client.query(
            'INSERT INTO product_addons (product_id, addon_id) VALUES ($1, $2)',
            [product.id, addonId]
          );
        }
      }
      
      await client.query('COMMIT');
      res.status(201).json(product);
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

router.put('/:id', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    const { id } = req.params;
    const { name, description, sku, barcode, price, cost_price, tax_rate, stock_quantity, low_stock_threshold, category_id, image_url, is_active } = req.body;
    
    const result = await pool.query(
      `UPDATE products SET name = $1, description = $2, sku = $3, barcode = $4, price = $5, cost_price = $6, tax_rate = $7, stock_quantity = $8, low_stock_threshold = $9, category_id = $10, image_url = $11, is_active = $12, updated_at = CURRENT_TIMESTAMP
       WHERE id = $13 AND organization_id = $14 RETURNING *`,
      [name, description, sku, barcode, price, cost_price, tax_rate, stock_quantity, low_stock_threshold, category_id, image_url, is_active, id, organizationId]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/:id', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    const { id } = req.params;
    
    const result = await pool.query(
      'UPDATE products SET is_active = false WHERE id = $1 AND organization_id = $2 RETURNING *',
      [id, organizationId]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }
    
    res.json({ message: 'Product deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/categories/list', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    
    const result = await pool.query(
      'SELECT * FROM categories WHERE organization_id = $1 AND is_active = true ORDER BY sort_order, name',
      [organizationId]
    );
    
    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/categories', async (req: AuthRequest, res) => {
  try {
    const { organizationId } = req.user!;
    const { name, description, image_url, sort_order } = req.body;
    
    const result = await pool.query(
      'INSERT INTO categories (organization_id, name, description, image_url, sort_order) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [organizationId, name, description, image_url, sort_order]
    );
    
    res.status(201).json(result.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
