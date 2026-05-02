// src/services/webhook.dispatcher.js
import axios from "axios";
import crypto from "crypto";
import db from "../database/database.js";
import { logInfo, logError } from "../utils/logger.js";
import { decryptData } from "../utils/crypto.js"; // <--- Import vital para destrancar o segredo

/**
 * Envia notificação para o cliente (Merchant)
 */
export async function dispatchWebhook(paymentId) {
  try {
    // 1. Buscar dados do pagamento e do merchant (COM SEGREDO CRIPTOGRAFADO)
    // Note que buscamos 'webhook_secret_enc' agora
    const result = await db.query(`
      SELECT 
        p.id, p.status, p.amount_brl, p.amount_usdc, p.transaction_hash, p.merchant_id,
        m.webhook_url, m.webhook_secret_enc
      FROM payments p
      JOIN api_keys k ON p.merchant_id = k.merchant_id
      JOIN merchants m ON k.owner_merchant_id = m.id
      WHERE p.id = $1
    `, [paymentId]);

    if (result.rows.length === 0) return;

    const data = result.rows[0];
    const { webhook_url, webhook_secret_enc } = data;

    // Se o cliente não configurou webhook, não fazemos nada
    if (!webhook_url) return;

    console.log(`🔔 Disparando Webhook para ${webhook_url} (Pagamento ${paymentId})...`);

    // 2. Descriptografar o Segredo
    // Usamos a função que lê a ENCRYPTION_KEY do .env para destrancar o dado do banco
    let secret = "default_secret";
    if (webhook_secret_enc) {
        const decrypted = decryptData(webhook_secret_enc);
        if (decrypted) secret = decrypted;
    }

    // 3. Montar Payload (O que o cliente vai receber)
    const payload = {
      event: "payment.updated",
      payment_id: data.id,
      merchant_reference: data.merchant_id,
      status: data.status,
      amount: {
        brl: data.amount_brl,
        usdc: data.amount_usdc
      },
      tx_hash: data.transaction_hash,
      timestamp: new Date().toISOString()
    };

    // 4. Assinar Payload (Segurança Enterprise)
    const payloadString = JSON.stringify(payload);
    const signature = crypto
      .createHmac("sha256", secret)
      .update(payloadString)
      .digest("hex");

    // 5. Enviar Request
    let status = "pending";
    let httpCode = 0;
    let responseBody = "";

    try {
      const response = await axios.post(webhook_url, payload, {
        headers: {
          "Content-Type": "application/json",
          "X-Nexus-Signature": signature,
          "User-Agent": "Nexus-Webhook/1.0"
        },
        timeout: 10000 // 10 segundos timeout
      });

      status = "success";
      httpCode = response.status;
      responseBody = JSON.stringify(response.data || {}).substring(0, 1000); 
      logInfo(`✅ Webhook entregue: ${httpCode}`);

    } catch (reqErr) {
      status = "failed";
      httpCode = reqErr.response?.status || 0;
      responseBody = reqErr.message;
      logError(`❌ Falha na entrega do Webhook: ${reqErr.message}`);
    }

    // 6. Registrar Tentativa (Auditoria)
    await db.query(`
      INSERT INTO webhook_attempts 
      (payment_id, url, status, http_code, response_body)
      VALUES ($1, $2, $3, $4, $5)
    `, [paymentId, webhook_url, status, httpCode, responseBody]);

  } catch (err) {
    console.error("Erro interno no Dispatcher:", err);
  }
}