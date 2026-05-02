// src/services/webhook.retry.js
import axios from "axios";
import crypto from "crypto";
import db from "../database/database.js";
import { logInfo, logWarn, logError } from "../utils/logger.js";
import { decryptData } from "../utils/crypto.js"; // <--- Import essencial

// Configurações de Retentativa
const MAX_ATTEMPTS = 5;
const BATCH_SIZE = 20; 

function getNextAttemptDelay(attempt) {
  const delays = [1, 5, 15, 60, 120]; // Minutos
  const minutes = delays[attempt] || 120;
  return `NOW() + INTERVAL '${minutes} minutes'`;
}

export async function runWebhookRetry() {
  try {
    const client = await db.pool.connect();
    
    // Busca falhas que já passaram do tempo de espera
    // Usamos SKIP LOCKED para permitir concorrência sem travar
    const result = await client.query(`
      SELECT 
        w.id, w.payment_id, w.url, w.attempt_count
      FROM webhook_attempts w
      WHERE w.status = 'failed'
        AND w.attempt_count < $1
        AND w.next_attempt_at <= NOW()
      ORDER BY w.next_attempt_at ASC
      LIMIT $2
      FOR UPDATE SKIP LOCKED
    `, [MAX_ATTEMPTS, BATCH_SIZE]);

    if (result.rows.length === 0) {
      client.release();
      return;
    }

    console.log(`🔄 Retry: Retentando ${result.rows.length} webhooks falhos...`);

    for (const attempt of result.rows) {
      await processSingleRetry(client, attempt);
    }

    client.release();

  } catch (err) {
    console.error("❌ Erro no Webhook Retry Cron:", err);
  }
}

async function processSingleRetry(client, attemptRow) {
  const { id, payment_id, url, attempt_count } = attemptRow;

  try {
    // 1. Reconstrói dados do pagamento
    const payRes = await client.query(`SELECT * FROM payments WHERE id = $1`, [payment_id]);
    if (payRes.rows.length === 0) return; 
    const payment = payRes.rows[0];

    // 2. Busca e DESCRIPTOGRAFA o segredo
    // AQUI ESTÁ A CORREÇÃO: Buscamos a coluna criptografada
    const secretRes = await client.query(`
        SELECT m.webhook_secret_enc 
        FROM merchants m 
        JOIN api_keys k ON m.id = k.owner_merchant_id 
        WHERE k.merchant_id = $1
    `, [payment.merchant_id]);
    
    let secret = "default_secret";
    
    if (secretRes.rows.length > 0 && secretRes.rows[0].webhook_secret_enc) {
        // AQUI A MÁGICA: Destrancamos o segredo usando a chave do .env
        const decrypted = decryptData(secretRes.rows[0].webhook_secret_enc);
        if (decrypted) secret = decrypted;
    }

    // 3. Monta Payload
    const payload = {
      event: "payment.updated",
      payment_id: payment.id,
      merchant_reference: payment.merchant_id,
      status: payment.status,
      amount: {
        brl: payment.amount_brl,
        usdc: payment.amount_usdc
      },
      tx_hash: payment.transaction_hash,
      timestamp: new Date().toISOString(),
      retry_count: attempt_count + 1
    };

    // 4. Assina (HMAC) com o segredo destrancado
    const signature = crypto
      .createHmac("sha256", secret)
      .update(JSON.stringify(payload))
      .digest("hex");

    // 5. Tenta Enviar
    try {
      const response = await axios.post(url, payload, {
        headers: {
          "Content-Type": "application/json",
          "X-Nexus-Signature": signature,
          "User-Agent": "Nexus-Webhook-Retry/1.0"
        },
        timeout: 10000
      });

      // SUCESSO!
      await client.query(`
        UPDATE webhook_attempts
        SET status = 'success', http_code = $1, response_body = $2, updated_at = NOW()
        WHERE id = $3
      `, [response.status, "Retry Success", id]);

      logInfo(`✅ Retry Webhook #${id} entregue com sucesso!`);

    } catch (reqErr) {
      // FALHOU DE NOVO
      const nextDelay = getNextAttemptDelay(attempt_count + 1);
      const httpCode = reqErr.response?.status || 0;
      const newStatus = (attempt_count + 1) >= MAX_ATTEMPTS ? 'abandoned' : 'failed';

      await client.query(`
        UPDATE webhook_attempts
        SET status = $1, 
            attempt_count = attempt_count + 1,
            http_code = $2,
            response_body = $3,
            next_attempt_at = ${nextDelay},
            updated_at = NOW()
        WHERE id = $4
      `, [newStatus, httpCode, reqErr.message.substring(0, 200), id]);

      logWarn(`⚠️ Retry Webhook #${id} falhou. Próxima tentativa em: ${nextDelay}`);
    }

  } catch (err) {
    console.error(`Erro processando retry ${id}:`, err);
  }
} 