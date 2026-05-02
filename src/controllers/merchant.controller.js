// src/controllers/merchant.controller.js
import db from "../database/database.js";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { hashApiKey } from "../utils/hash.js";
import { logInfo, logError } from "../utils/logger.js";
import { encryptData } from "../utils/crypto.js";

// ==========================================================
// 1. SIGNUP (Cria Conta + Chave API)
// ==========================================================
export async function signupMerchant(req, res) {
  const { name, email, settlement_address, password, webhook_url } = req.body;
  const client = await db.pool.connect();

  try {
    // Verifica duplicidade
    const check = await client.query("SELECT id FROM merchants WHERE email = $1", [email]);
    if (check.rows.length > 0) {
      return res.status(409).json({ success: false, error: "Email já cadastrado." });
    }

    // Hash da senha
    const passwordHash = await bcrypt.hash(password, 10);

    // Criptografa segredo do webhook (se houver URL)
    let webhookSecretEnc = null;
    if (webhook_url) {
        const secretRaw = crypto.randomBytes(32).toString("hex");
        webhookSecretEnc = encryptData(secretRaw);
    }

    await client.query("BEGIN");

    // Insere Merchant com colunas de branding e config padrão
    const insertMerchantSQL = `
      INSERT INTO merchants (
        name, email, password_hash, settlement_address, 
        webhook_url, webhook_secret_enc, 
        display_name, brand_color, checkout_config,
        is_active
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, '#4F46E5', '{}', true)
      RETURNING id
    `;
    
    const merchantRes = await client.query(insertMerchantSQL, [
      name, email, passwordHash, settlement_address, 
      webhook_url || null, webhookSecretEnc,
      name // display_name padrão é o nome da empresa
    ]);
    const merchantId = merchantRes.rows[0].id;

    // Gera Primeira API Key
    const apiKeyRaw = `nexus_live_${crypto.randomBytes(16).toString("hex")}`;
    const apiKeyHash = hashApiKey(apiKeyRaw);
    const publicId = `store_${crypto.randomBytes(4).toString("hex")}`;

    await client.query(`
      INSERT INTO api_keys (merchant_id, key_type, api_key_hash, owner_merchant_id)
      VALUES ($1, 'live', $2, $3)
    `, [publicId, apiKeyHash, merchantId]);

    await client.query("COMMIT");

    logInfo(`👤 Novo Merchant Cadastrado: ${email} (${merchantId})`);

    return res.status(201).json({
      success: true,
      message: "Conta criada com sucesso!",
      data: {
        merchant_id: merchantId,
        public_id: publicId,
        api_key: apiKeyRaw, 
        settlement_address
      }
    });

  } catch (err) {
    await client.query("ROLLBACK");
    logError("Erro no Signup:", err);
    return res.status(500).json({ success: false, error: "Erro interno." });
  } finally {
    client.release();
  }
}

// ==========================================================
// 2. LOGIN (Autenticação para Dashboard)
// ==========================================================
export async function loginMerchant(req, res) {
  const { email, password } = req.body;

  try {
    const result = await db.query(`
      SELECT id, name, email, password_hash, settlement_address 
      FROM merchants 
      WHERE email = $1
    `, [email]);

    const merchant = result.rows[0];

    if (!merchant) {
      return res.status(401).json({ success: false, error: "Credenciais inválidas." });
    }

    const isMatch = await bcrypt.compare(password, merchant.password_hash);
    
    if (!isMatch) {
      return res.status(401).json({ success: false, error: "Credenciais inválidas." });
    }

    // Gera Token JWT (24h)
    const token = jwt.sign(
        { id: merchant.id, email: merchant.email },
        process.env.JWT_SECRET,
        { expiresIn: '24h' }
    );

    logInfo(`🔓 Login realizado: ${merchant.email}`);

    return res.json({
      success: true,
      message: "Login realizado",
      token, 
      data: {
        id: merchant.id,
        name: merchant.name,
        email: merchant.email,
        settlement_address: merchant.settlement_address
      }
    });

  } catch (err) {
    logError("Erro Login:", err);
    return res.status(500).json({ success: false, error: "Erro interno." });
  }
}

// ==========================================================
// 3. ATUALIZAR PERFIL (Configurações Completas)
// ==========================================================
export async function updateMerchantProfile(req, res) {
  const merchantId = req.owner_merchant_id; // Vem do Token
  // Adicionado description, logo_url e pix_key
  const { display_name, brand_color, webhook_url, checkout_config, description, logo_url, pix_key } = req.body;

  try {
    if (!merchantId) return res.status(401).json({ success: false, error: "Não autorizado" });

    // Se o cliente mudou o webhook_url, precisaríamos gerar um novo segredo (opcional)
    // Por enquanto, atualizamos os campos visuais e de config
    await db.query(`
      UPDATE merchants 
      SET 
        display_name = COALESCE($1, display_name),
        brand_color = COALESCE($2, brand_color),
        webhook_url = COALESCE($3, webhook_url),
        checkout_config = COALESCE($4, checkout_config),
        description = COALESCE($5, description),
        logo_url = COALESCE($6, logo_url),
        pix_key = COALESCE($7, pix_key)
      WHERE id = $8
    `, [display_name, brand_color, webhook_url, checkout_config, description, logo_url, pix_key, merchantId]);

    logInfo(`🎨 Merchant atualizou perfil: ${merchantId}`);

    return res.json({
      success: true,
      message: "Configurações salvas com sucesso"
    });

  } catch (err) {
    logError("Erro Update Profile:", err);
    return res.status(500).json({ success: false, error: "Erro ao atualizar perfil." });
  }
}

// ==========================================================
// 4. OBTER PERFIL (Para preencher o formulário do Dashboard)
// ==========================================================
export async function getMerchantProfile(req, res) {
  const merchantId = req.owner_merchant_id; 
  try {
    const result = await db.query(`
      SELECT 
        name, email, settlement_address, 
        display_name, brand_color, webhook_url, 
        checkout_config, description, logo_url, pix_key
      FROM merchants WHERE id = $1
    `, [merchantId]);

    if (result.rows.length === 0) return res.status(404).json({ success: false, error: "Não encontrado" });

    return res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    logError("Erro Get Profile:", err);
    return res.status(500).json({ success: false, error: "Erro interno" });
  }
}