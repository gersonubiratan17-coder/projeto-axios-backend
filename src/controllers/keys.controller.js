// src/controllers/keys.controller.js
import crypto from "crypto";
import db from "../database/database.js";
import { hashApiKey } from "../utils/hash.js";
import { logInfo, logError } from "../utils/logger.js";

// ============================================================
// GERAÇÃO DE CHAVE
// ============================================================
function generateApiKey(type = "live") {
  const prefix = type === "test" ? "nexus_test_" : "nexus_live_";
  const random = crypto.randomBytes(32).toString("hex"); // 64 chars
  return `${prefix}${random}`;
}

// Mascara para exibição (Mostra só o final)
function maskApiKey(apiKey) {
  if (!apiKey) return "";
  // Se for uma chave inteira (começa com nexus_), mascaramos o meio
  if (apiKey.startsWith("nexus_")) {
      const parts = apiKey.split("_");
      const prefix = parts.slice(0, 2).join("_"); // nexus_live
      const hashPart = parts[2];
      const last4 = hashPart.slice(-4);
      return `${prefix}_********************${last4}`;
  }
  // Se já for um hash no banco (antigo), não mostramos nada
  return "********************";
}

// ============================================================
// 1. CRIAR NOVA CHAVE (API)
// ATENÇÃO: Esta rota cria chaves para o Merchant JÁ LOGADO
// ============================================================
export async function createApiKey(req, res) {
  try {
    // Pegamos o ID do merchant autenticado (via authRequired)
    const ownerId = req.owner_merchant_id;
    const merchantIdPublico = req.merchant_id; // ID público (ex: loja_rabby_123)
    
    // Se não tiver ownerId (ex: chamou rota sem auth), erro
    if (!ownerId) {
        return res.status(403).json({ success: false, error: "Acesso negado: Requer Merchant Autenticado" });
    }

    const { key_type = "live" } = req.body;

    if (!["live", "test"].includes(key_type)) {
      return res.status(400).json({ success: false, error: "Tipo inválido (live/test)" });
    }

    // 1. Gerar Chave Real (Texto Plano)
    const apiKeyRaw = generateApiKey(key_type);
    
    // 2. Gerar Hash (Para o Banco)
    const apiKeyHash = hashApiKey(apiKeyRaw);

    // 3. Salvar no Banco
    const result = await db.query(
      `
      INSERT INTO api_keys (merchant_id, key_type, api_key_hash, owner_merchant_id)
      VALUES ($1, $2, $3, $4)
      RETURNING id, created_at
      `,
      [merchantIdPublico, key_type, apiKeyHash, ownerId]
    );

    // 4. Log Seguro (NÃO logamos a chave)
    await db.query(
      `INSERT INTO audit_logs (event_type, message, details) VALUES ($1, $2, $3::jsonb)`,
      ["API_KEY_CREATED", `Nova chave ${key_type} criada`, JSON.stringify({ merchant: merchantIdPublico, key_id: result.rows[0].id })]
    );

    logInfo(`🔑 Chave criada para ${merchantIdPublico} (ID: ${result.rows[0].id})`);

    // 5. Retornar a Chave Real (ÚNICA VEZ)
    return res.status(201).json({
      success: true,
      message: "Chave criada. COPIE AGORA, ela não será mostrada novamente.",
      data: {
        id: result.rows[0].id,
        api_key: apiKeyRaw, // Aqui mostramos a inteira
        created_at: result.rows[0].created_at
      }
    });

  } catch (error) {
    logError("Erro createApiKey:", error);
    return res.status(500).json({ success: false, error: "Erro interno" });
  }
}

// ============================================================
// 2. LISTAR CHAVES (Mascaradas)
// ============================================================
export async function listApiKeys(req, res) {
  try {
    const ownerId = req.owner_merchant_id;

    // Busca todas as chaves desse merchant
    const result = await db.query(
      `
      SELECT id, key_type, created_at, api_key_hash
      FROM api_keys
      WHERE owner_merchant_id = $1
      ORDER BY created_at DESC
      `,
      [ownerId]
    );

    // Mapeia para não devolver o hash (inútil) e sim uma máscara fake
    const keys = result.rows.map((row) => ({
      id: row.id,
      key_type: row.key_type,
      created_at: row.created_at,
      // Não temos como "desmascarar" o hash, então mostramos um placeholder
      masked_key: `nexus_${row.key_type}_********************` 
    }));

    return res.json({
      success: true,
      data: keys
    });

  } catch (error) {
    logError("Erro listApiKeys:", error);
    return res.status(500).json({ success: false, error: "Erro ao listar" });
  }
}

// ============================================================
// 3. ROTACIONAR CHAVE
// ============================================================
export async function rotateApiKey(req, res) {
  try {
    const ownerId = req.owner_merchant_id;
    const { key_id } = req.body;

    if (!key_id) return res.status(400).json({ success: false, error: "ID da chave obrigatório" });

    // Verifica se a chave é dele
    const check = await db.query(
        "SELECT id, key_type FROM api_keys WHERE id = $1 AND owner_merchant_id = $2",
        [key_id, ownerId]
    );

    if (check.rows.length === 0) {
        return res.status(404).json({ success: false, error: "Chave não encontrada" });
    }

    const currentType = check.rows[0].key_type;

    // Gera Nova
    const newKeyRaw = generateApiKey(currentType);
    const newKeyHash = hashApiKey(newKeyRaw);

    // Atualiza (Substitui a velha pela nova)
    await db.query(
        "UPDATE api_keys SET api_key_hash = $1, created_at = NOW() WHERE id = $2",
        [newKeyHash, key_id]
    );

    await db.query(
      `INSERT INTO audit_logs (event_type, message, details) VALUES ($1, $2, $3::jsonb)`,
      ["API_KEY_ROTATED", `Chave ${key_id} rotacionada`, JSON.stringify({ merchant_owner: ownerId })]
    );

    return res.json({
        success: true,
        message: "Chave rotacionada. COPIE A NOVA AGORA.",
        data: {
            id: key_id,
            new_api_key: newKeyRaw // Mostra a nova inteira
        }
    });

  } catch (error) {
    logError("Erro rotateApiKey:", error);
    return res.status(500).json({ success: false, error: "Erro ao rotacionar" });
  }
}