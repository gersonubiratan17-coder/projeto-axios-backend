// scripts/simulateWebhook.js
import "dotenv/config";
import db from "../src/database/database.js";
import { dispatchWebhook } from "../src/services/webhook.dispatcher.js";
import crypto from "crypto";

async function simular() {
  const client = await db.pool.connect();
  try {
    console.log("🧪 Iniciando Simulação de Webhook...");

    // 1. Achar o Merchant da Rabby (que tem a URL certa)
    // Buscamos qualquer chave que tenha dono
    const merchantRes = await client.query(`
        SELECT k.merchant_id 
        FROM api_keys k
        JOIN merchants m ON k.owner_merchant_id = m.id
        WHERE m.email = 'admin@rabby.test'
        LIMIT 1
    `);

    if (merchantRes.rows.length === 0) {
        throw new Error("Loja Rabby não encontrada! Rode o createMerchant.js primeiro.");
    }

    const merchantIdPublico = merchantRes.rows[0].merchant_id;
    console.log(`👤 Merchant encontrado: ${merchantIdPublico}`);

    // 2. Criar um Pagamento FAKE direto no banco (Status: PAID)
    const fakeHash = "0x" + crypto.randomBytes(32).toString("hex");
    
    const paymentRes = await client.query(`
        INSERT INTO payments 
        (merchant_id, amount_brl, amount_usdc, status, transaction_hash, created_at, updated_at)
        VALUES ($1, 100.00, 20.00, 'paid', $2, NOW(), NOW())
        RETURNING id
    `, [merchantIdPublico, fakeHash]);

    const novoId = paymentRes.rows[0].id;
    console.log(`💰 Pagamento FAKE criado no banco: ID #${novoId}`);

    // 3. Disparar o Webhook
    console.log("📨 Enviando notificação...");
    await dispatchWebhook(novoId);

    console.log("✅ Teste finalizado! Olhe o site webhook.site AGORA.");

  } catch (err) {
    console.error("❌ Erro:", err);
  } finally {
    client.release();
    process.exit();
  }
}

simular();