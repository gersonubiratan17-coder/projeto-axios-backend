// src/controllers/webhook.controller.js
import db from "../database/database.js";
import { verifySignature } from "../utils/signature.js";
import { logInfo, logError } from "../utils/logger.js"; // Usando nosso logger

const TIMESTAMP_TOLERANCE_MS = 5 * 60 * 1000;

export async function webhookPaymentHandler(req, res) {
  try {
    const rawBody = req.rawBody; 
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress;

    if (!rawBody) {
      return res.status(400).json({ success: false, error: "Payload vazio" });
    }

    const signature = req.headers["x-webhook-signature"];
    const timestampHeader = req.headers["x-webhook-timestamp"];

    if (!signature || !timestampHeader) {
      return res.status(401).json({ success: false, error: "Assinatura ausente" });
    }

    // Validação Anti-Replay
    const timestamp = Number(timestampHeader);
    const now = Date.now();

    if (Number.isNaN(timestamp) || Math.abs(now - timestamp) > TIMESTAMP_TOLERANCE_MS) {
        return res.status(401).json({ success: false, error: "Request expirado" });
    }

    // Validação HMAC
    const secret = process.env.WEBHOOK_SECRET;
    if (!secret) {
      logError("🚨 CRÍTICO: WEBHOOK_SECRET não definido!");
      return res.status(500).json({ success: false, error: "Erro de configuração" });
    }

    const isValid = verifySignature(rawBody, signature, secret);

    if (!isValid) {
      logError(`❌ Webhook: Assinatura inválida. IP: ${ip}`);
      return res.status(403).json({ success: false, error: "Assinatura inválida" });
    }

    // Processamento
    const { payment_id, tx_hash } = req.body;

    if (!payment_id || !tx_hash) {
        return res.status(400).json({ success: false, error: "Dados incompletos" });
    }

    // Idempotência
    const result = await db.query("SELECT status FROM payments WHERE id = $1", [payment_id]);
    
    if (result.rows.length === 0) {
        return res.status(404).json({ success: false, error: "Pagamento não encontrado" });
    }

    if (result.rows[0].status === 'paid') {
        return res.status(200).json({ success: true, message: "Já processado" });
    }

    // Update
    await db.query(`
        UPDATE payments 
        SET status = 'paid', transaction_hash = $1, settlement_date = NOW(), updated_at = NOW()
        WHERE id = $2
    `, [tx_hash, payment_id]);

    await db.query(`
        INSERT INTO audit_logs (event_type, message, details)
        VALUES ('WEBHOOK_CONFIRMED', 'Pagamento confirmado via Webhook Externo', $1)
    `, [JSON.stringify(req.body)]);

    logInfo(`✅ Webhook: Pagamento ${payment_id} confirmado.`);
    return res.json({ success: true });

  } catch (err) {
    logError("Erro fatal no Webhook:", err);
    return res.status(500).json({ success: false, error: "Erro interno" });
  }
}