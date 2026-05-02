// src/routes/analytics.routes.js
import { Router } from "express";
import db from "../database/database.js";

const router = Router();

router.post("/track", async (req, res) => {
  const { productId, event, email } = req.body;

  try {
    // Inserção rápida e silenciosa
    await db.query(`
      INSERT INTO analytics_events (payment_link_id, event_type, customer_email)
      VALUES ($1, $2, $3)
    `, [productId, event, email || null]);

    res.json({ success: true });
  } catch (error) {
    console.error("Erro no analytics:", error);
    res.json({ success: false }); // Não retorna erro 500 para não quebrar o front
  }
});

export default router;