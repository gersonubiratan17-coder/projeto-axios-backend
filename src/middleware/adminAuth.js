// src/middleware/adminAuth.js
import "dotenv/config";

export function authAdmin(req, res, next) {
  const secret = req.headers["x-admin-secret"];
  const expected = process.env.ADMIN_SECRET;

  // --- DEBUG TEMPORÁRIO (Apagar depois) ---
  console.log("🔍 DEBUG ADMIN AUTH:");
  console.log(`📥 Recebido do Insomnia: '${secret}'`);
  console.log(`🔐 Esperado do .env:     '${expected}'`);
  console.log("--------------------------");
  // ----------------------------------------

  if (!secret || secret !== expected) {
    console.warn(`🚨 Tentativa de acesso Admin negada. IP: ${req.ip}`);
    return res.status(403).json({ success: false, error: "Acesso negado." });
  }

  next();
}