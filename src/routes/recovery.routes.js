// src/routes/recovery.routes.js
import { Router } from "express";
import db from "../database/database.js";
import jwt from "jsonwebtoken";

const router = Router();

// Middleware de Autenticação (Para garantir que só o dono veja seus leads)
const authenticate = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: "Token ausente" });

  try {
    const secret = process.env.JWT_SECRET || "segredo_super_secreto";
    req.user = jwt.verify(token, secret);
    next();
  } catch (err) {
    return res.status(403).json({ error: "Token inválido" });
  }
};

// 1. CAPTURAR LEAD (PÚBLICO - Usado pelo Checkout)
router.post("/capture", async (req, res) => {
  const { productId, name, phone, email, message } = req.body;

  try {
    // Verifica duplicidade no dia (para não spammar o banco)
    const check = await db.query(`
      SELECT id FROM abandoned_carts 
      WHERE payment_link_id = $1 AND customer_email = $2 
      AND created_at > current_date
    `, [productId, email]);

    if (check.rows.length === 0) {
      await db.query(`
        INSERT INTO abandoned_carts (payment_link_id, customer_name, customer_phone, customer_email, last_step_order)
        VALUES ($1, $2, $3, $4, 0)
      `, [productId, name, phone || null, email]);
      
      console.log(`✅ LEAD ANOTADO COM SUCESSO: ${name} (${email})`);
    }

    res.json({ success: true });
  } catch (error) {
    console.error("❌ Erro no recovery capture:", error);
    res.json({ success: false }); // Retorna sucesso pro front não travar
  }
});

// 2. LISTAR LEADS (PRIVADO - Usado pelo Dashboard)
router.get("/list", authenticate, async (req, res) => {
  try {
    const merchantId = req.user.id;

    // Faz um JOIN para pegar o nome do produto também
    const result = await db.query(`
      SELECT 
        ac.id, 
        ac.customer_name, 
        ac.customer_phone, 
        ac.customer_email, 
        ac.created_at, 
        ac.status, 
        ac.recovered,
        pl.title as product_title,
        pl.price_brl
      FROM abandoned_carts ac
      JOIN payment_links pl ON ac.payment_link_id = pl.id
      WHERE pl.merchant_id = $1
      ORDER BY ac.created_at DESC
      LIMIT 100
    `, [merchantId]);

    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error("Erro ao listar leads:", error);
    res.status(500).json({ error: "Erro interno" });
  }
});

export default router;