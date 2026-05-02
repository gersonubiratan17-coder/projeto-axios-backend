// src/middleware/auth.js
import db from "../database/database.js";
import jwt from "jsonwebtoken";
import { hashApiKey } from "../utils/hash.js";

// Helper para extrair API Key do Header
function extractApiKey(req) {
  const raw = req.headers["x-api-key"];
  if (!raw || typeof raw !== "string") return null;
  return raw.trim();
}

// Helper para extrair Token Bearer (O Crachá do Dashboard)
function extractBearerToken(req) {
  const authHeader = req.headers["authorization"];
  if (!authHeader) return null;
  
  const parts = authHeader.split(" ");
  if (parts.length === 2 && parts[0] === "Bearer") return parts[1];
  return null;
}

// Busca chave no banco pelo Hash
async function findApiKeyByHash(plainApiKey) {
  const hash = hashApiKey(plainApiKey);
  const result = await db.query(
    `SELECT merchant_id, key_type, owner_merchant_id FROM api_keys WHERE api_key_hash = $1 LIMIT 1`,
    [hash]
  );
  if (!result.rows.length) return null;
  return result.rows[0];
}

function isKeyTypeAllowed(key_type) {
  const env = (process.env.NODE_ENV || "development").toLowerCase();
  if (env === "production") return key_type === "live";
  return ["live", "test"].includes(key_type);
}

export async function authRequiredMerchantKey(req, res, next) {
  try {
    // 1. Tenta Autenticação via API Key (Scripts/Integração)
    const apiKey = extractApiKey(req);
    
    if (apiKey) {
        if (apiKey.length < 10) return res.status(401).json({ success: false, error: "API Key inválida" });
        
        const keyRow = await findApiKeyByHash(apiKey);
        if (!keyRow) return res.status(401).json({ success: false, error: "Credenciais inválidas" });
        if (!isKeyTypeAllowed(keyRow.key_type)) return res.status(403).json({ success: false, error: "Ambiente não permitido" });

        req.merchant_id = keyRow.merchant_id;
        req.api_key_type = keyRow.key_type;
        req.owner_merchant_id = keyRow.owner_merchant_id;
        return next();
    }

    // 2. Tenta Autenticação via JWT (Dashboard/Login)
    const token = extractBearerToken(req);

    if (token) {
        try {
            // Verifica se o segredo existe
            if (!process.env.JWT_SECRET) {
                console.error("🚨 ERRO CRÍTICO: JWT_SECRET não definido no .env");
                return res.status(500).json({ success: false, error: "Erro de configuração no servidor" });
            }

            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            
            // O token contém o ID do dono (owner_id)
            // Injetamos isso no request para o controller usar
            req.owner_merchant_id = decoded.id;
            req.merchant_id = undefined; // Dashboard vê tudo, não é restrito a uma loja só
            req.auth_method = "jwt";
            
            return next();
        } catch (jwtErr) {
            return res.status(401).json({ success: false, error: "Sessão expirada ou inválida. Faça login novamente." });
        }
    }

    // Se não mandou nada
    return res.status(401).json({ success: false, error: "Autenticação necessária (API Key ou Token)" });

  } catch (err) {
    console.error("Erro Auth:", err);
    return res.status(500).json({ success: false, error: "Erro na autenticação" });
  }
}

// Versão Opcional para rotas públicas que aceitam auth
export async function authOptionalMerchantKey(req, res, next) {
  try {
    const apiKey = extractApiKey(req);
    const token = extractBearerToken(req);

    if (!apiKey && !token) {
      req.merchant_id = "dev_guest";
      return next();
    }
    return authRequiredMerchantKey(req, res, next);
  } catch (err) {
    next();
  }
}