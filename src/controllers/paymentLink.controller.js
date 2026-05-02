// src/controllers/paymentLink.controller.js
import db from "../database/database.js";
import crypto from "crypto";
import { logInfo, logError } from "../utils/logger.js";
import { createPayment } from "../services/payment.service.js"; // Importante para iniciar o pagamento

// ==========================================================
// 1. CRIAR NOVO LINK (Dashboard)
// ==========================================================
export async function createPaymentLink(req, res) {
  const merchantId = req.owner_merchant_id; // Vem do Token JWT
  const { title, description, price_brl, brand_color, slug, checkout_config } = req.body;

  try {
    // Se não enviou slug, gera um aleatório (ex: curso-vip-a1b2)
    const finalSlug = slug || `${title.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-')}-${crypto.randomBytes(2).toString('hex')}`;

    // Verifica se slug já existe
    const check = await db.query("SELECT id FROM payment_links WHERE slug = $1", [finalSlug]);
    if (check.rows.length > 0) {
        return res.status(409).json({ success: false, error: "Este link personalizado já existe. Escolha outro slug." });
    }

    const result = await db.query(`
      INSERT INTO payment_links 
      (merchant_id, title, description, price_brl, brand_color, slug, checkout_config)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id, slug, created_at
    `, [merchantId, title, description || null, price_brl, brand_color || null, finalSlug, checkout_config || {}]);

    logInfo(`🔗 Novo Link criado: ${finalSlug} (Merchant: ${merchantId})`);

    return res.status(201).json({
      success: true,
      message: "Link de pagamento criado!",
      data: result.rows[0]
    });

  } catch (err) {
    logError("Erro Create Link:", err);
    return res.status(500).json({ success: false, error: "Erro ao criar link." });
  }
}

// ==========================================================
// 2. LISTAR LINKS DO MERCHANT (Dashboard)
// ==========================================================
export async function listMyLinks(req, res) {
  const merchantId = req.owner_merchant_id;
  try {
    const result = await db.query(`
      SELECT id, title, price_brl, slug, brand_color, is_active, created_at 
      FROM payment_links 
      WHERE merchant_id = $1 
      ORDER BY created_at DESC
    `, [merchantId]);

    return res.json({ success: true, data: result.rows });
  } catch (err) {
    logError("Erro List Links:", err);
    return res.status(500).json({ success: false, error: "Erro ao listar links." });
  }
}

// ==========================================================
// 3. OBTER DETALHES DO LINK (PÚBLICO - RENDERIZAÇÃO)
// Usada pelo Frontend para desenhar a tela de pagamento
// ==========================================================
export async function getLinkPublicData(req, res) {
  const { slug } = req.params;
  try {
    // Fazemos JOIN para pegar branding padrão do merchant se o link não tiver específico
    const result = await db.query(`
      SELECT 
        l.id, l.title, l.description, l.price_brl, l.checkout_config,
        COALESCE(l.brand_color, m.brand_color) as brand_color, -- Usa cor do link ou da loja
        m.name as merchant_name, 
        m.logo_url,
        m.display_name
      FROM payment_links l
      JOIN merchants m ON l.merchant_id = m.id
      WHERE l.slug = $1 AND l.is_active = TRUE
    `, [slug]);

    if (result.rows.length === 0) return res.status(404).json({ success: false, error: "Link não encontrado ou inativo." });

    return res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    logError("Erro Get Link Public:", err);
    return res.status(500).json({ success: false, error: "Erro ao buscar link." });
  }
}

// ==========================================================
// 4. INICIAR PAGAMENTO VIA LINK (PÚBLICO - GATILHO)
// O cliente clica em "Pagar" e essa rota cria a transação real
// ==========================================================
export async function initiateLinkPayment(req, res) {
  const { slug } = req.params;
  try {
    // Busca o preço e o ID público do merchant (que está na tabela api_keys)
    const linkRes = await db.query(`
        SELECT l.price_brl, k.merchant_id as public_merchant_id
        FROM payment_links l
        JOIN merchants m ON l.merchant_id = m.id
        JOIN api_keys k ON k.owner_merchant_id = m.id -- Pega qualquer chave válida para identificar o merchant
        WHERE l.slug = $1 AND l.is_active = TRUE
        LIMIT 1
    `, [slug]);

    if (linkRes.rows.length === 0) return res.status(404).json({ success: false, error: "Link não encontrado" });

    const { price_brl, public_merchant_id } = linkRes.rows[0];

    // Cria o pagamento usando o serviço principal
    const payment = await createPayment(public_merchant_id, Number(price_brl));

    return res.json({
        success: true,
        paymentId: payment.id
    });

  } catch (err) {
    logError("Erro Init Link:", err);
    return res.status(500).json({ success: false, error: "Erro ao iniciar pagamento" });
  }
}