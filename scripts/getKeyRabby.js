// scripts/getKeyRabby.js
import "dotenv/config";
import db from "../src/database/database.js";
import crypto from "crypto";
import { hashApiKey } from "../src/utils/hash.js";

async function resetKey() {
  const client = await db.pool.connect();
  try {
    // 1. Achar o ID da Loja Rabby
    const merchRes = await client.query("SELECT id, name FROM merchants WHERE email = 'admin@rabby.test'");
    if (merchRes.rows.length === 0) throw new Error("Loja não encontrada!");
    
    const merchantUUID = merchRes.rows[0].id;
    const name = merchRes.rows[0].name;

    // 2. Gerar Nova Chave
    const apiKeyRaw = `nexus_live_${crypto.randomBytes(16).toString("hex")}`;
    const apiKeyHash = hashApiKey(apiKeyRaw);
    const publicId = `loja_rabby_nova_${crypto.randomInt(1000,9999)}`;

    // 3. Salvar
    await client.query(`
      INSERT INTO api_keys (merchant_id, key_type, api_key_hash, owner_merchant_id)
      VALUES ($1, 'live', $2, $3)
    `, [publicId, apiKeyHash, merchantUUID]);

    console.log(`🔑 NOVA CHAVE PARA ${name}:`);
    console.log(`Merchant ID: ${publicId}`);
    console.log(`API Key:     ${apiKeyRaw}`);

  } catch (err) {
    console.error(err);
  } finally {
    client.release();
    process.exit();
  }
}
resetKey();