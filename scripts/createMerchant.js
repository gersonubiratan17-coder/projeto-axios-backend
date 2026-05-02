// scripts/createMerchant.js
import "dotenv/config";
import db from "../src/database/database.js";
import crypto from "crypto";
import { hashApiKey } from "../src/utils/hash.js";     // Importa Hashing
import { encryptData } from "../src/utils/crypto.js"; // Importa Criptografia

async function create() {
  const client = await db.pool.connect();
  try {
    console.log("🔒 Criando Merchant Blindado...");

    const merchantName = "Loja Segura LTDA";
    const merchantEmail = "seguranca@loja.com";
    const walletDestino = "0xBeD68973B45A4323218C42b72D64F60756410f57"; 
    
    // CRIPTOGRAFIA: O segredo do webhook vai cifrado
    const webhookSecretRaw = "segredo_super_secreto_123";
    const webhookSecretEnc = encryptData(webhookSecretRaw);

    // 1. Cria o Merchant
    const resMerch = await client.query(`
      INSERT INTO merchants (name, email, settlement_address, webhook_secret_enc)
      VALUES ($1, $2, $3, $4)
      RETURNING id
    `, [merchantName, merchantEmail, walletDestino, webhookSecretEnc]);
    
    const merchantUUID = resMerch.rows[0].id;

    // 2. Gera a Chave (Texto Plano) - Essa a gente MOSTRA pro usuário UMA VEZ
    const apiKeyRaw = `nexus_live_${crypto.randomBytes(16).toString("hex")}`;
    
    // 3. Gera o Hash - Esse a gente SALVA no banco
    const apiKeyHash = hashApiKey(apiKeyRaw);

    const merchantIdPublico = `loja_segura_${crypto.randomInt(1000,9999)}`;

    await client.query(`
      INSERT INTO api_keys (merchant_id, api_key_hash, owner_merchant_id)
      VALUES ($1, $2, $3)
    `, [merchantIdPublico, apiKeyHash, merchantUUID]);

    console.log("✅ CLIENTE CADASTRADO COM SEGURANÇA MÁXIMA!");
    console.log("------------------------------------------------");
    console.log("📝 Nome:             ", merchantName);
    console.log("------------------------------------------------");
    console.log("🔑 ID PÚBLICO:       ", merchantIdPublico);
    console.log("🔑 API KEY (COPIE):  ", apiKeyRaw); 
    console.log("   (No banco salvamos apenas o hash SHA256 indescritível)");
    console.log("------------------------------------------------");

  } catch (err) {
    console.error("❌ Erro:", err);
  } finally {
    client.release();
    process.exit();
  }
}

create();