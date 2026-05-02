import { Router } from "express";
import db from "../database/database.js";
import jwt from "jsonwebtoken";

const router = Router();

// Middleware de Autenticação
const authenticate = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ error: "Token ausente" });

  try {
    const secret = process.env.JWT_SECRET || "segredo_super_secreto";
    req.user = jwt.verify(token, secret);
    next();
  } catch (err) {
    return res.status(403).json({ error: "Token inválido" });
  }
};

// 1. LISTAR
router.get("/", authenticate, async (req, res) => {
  try {
    const merchantId = req.user.id;
    const result = await db.query(`
      SELECT * FROM payment_links 
      WHERE merchant_id = $1 
      ORDER BY created_at DESC
    `, [merchantId]);
    res.json({ success: true, data: result.rows });
  } catch (error) {
    res.status(500).json({ error: "Erro interno" });
  }
});

// 2. CRIAR
router.post("/", authenticate, async (req, res) => {
  try {
    const { title, price_brl, description, slug, cover_image, benefits } = req.body;
    const merchantId = req.user.id;

    if (!title || !price_brl || !slug) {
        return res.status(400).json({ error: "Dados incompletos" });
    }

    const merchantRes = await db.query("SELECT settlement_address FROM merchants WHERE id = $1", [merchantId]);
    const settlementAddress = merchantRes.rows[0]?.settlement_address;

    if (!settlementAddress) {
        return res.status(400).json({ error: "Configure sua carteira antes de criar produtos." });
    }

    const benefitsJson = JSON.stringify(benefits || []);

    const result = await db.query(`
      INSERT INTO payment_links (merchant_id, title, price_brl, description, slug, settlement_address, cover_image, benefits)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *;
    `, [merchantId, title, price_brl, description, slug, settlementAddress, cover_image, benefitsJson]);

    res.status(201).json({ success: true, data: result.rows[0] });

  } catch (error) {
    if (error.code === '23505') return res.status(400).json({ error: "Slug já existe." });
    res.status(500).json({ error: "Erro ao criar link" });
  }
});

// 3. ATUALIZAR
router.put("/:id", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { title, price_brl, description, slug, cover_image, benefits } = req.body;
    const merchantId = req.user.id;
    const benefitsJson = JSON.stringify(benefits || []);

    const result = await db.query(`
      UPDATE payment_links 
      SET title = $1, price_brl = $2, description = $3, slug = $4, cover_image = $5, benefits = $6
      WHERE id = $7 AND merchant_id = $8
      RETURNING *;
    `, [title, price_brl, description, slug, cover_image, benefitsJson, id, merchantId]);

    if (result.rows.length === 0) return res.status(404).json({ error: "Produto não encontrado." });

    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: "Erro ao atualizar." });
  }
});

// 4. ROTA PÚBLICA (Checkout) - ✅ AQUI ESTÁ A MÁGICA
router.get("/public/:identifier", async (req, res) => {
  try {
    const { identifier } = req.params;

    // Detecta se é UUID (ID direto) ou Slug
    const isUuid = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(identifier);

    let query = "";
    let params = [];

    // ✅ ATENÇÃO: Aqui nós selecionamos p.* (TUDO da tabela links)
    // Isso garante que collect_phone, enable_heatmap, etc venham junto!
    if (isUuid) {
        query = `
            SELECT p.*, m.name as merchant_name 
            FROM payment_links p
            JOIN merchants m ON p.merchant_id = m.id
            WHERE p.id::text = $1 AND p.active = true
        `;
        params = [identifier];
    } else {
        query = `
            SELECT p.*, m.name as merchant_name 
            FROM payment_links p
            JOIN merchants m ON p.merchant_id = m.id
            WHERE p.slug = $1 AND p.active = true
        `;
        params = [identifier];
    }

    const result = await db.query(query, params);

    if (result.rows.length === 0) return res.status(404).json({ error: "Produto não encontrado" });

    const product = result.rows[0];

    // ✅ Montamos a resposta garantindo que os campos booleanos estejam presentes
    // Se no banco estiver null, assumimos o padrão (true ou false)
    const responseData = {
        ...product,
        // Garante que o frontend receba as flags de inteligência e formulário
        collect_name: product.collect_name ?? true,
        collect_email: true, // Sempre obrigatório
        collect_phone: product.collect_phone ?? true,
        collect_document: product.collect_document ?? true,
        
        enable_heatmap: product.enable_heatmap ?? true,
        enable_recovery: product.enable_recovery ?? false,
        recovery_message: product.recovery_message,

        // Pagamentos (agora pegamos da tabela payment_links que a Settings atualiza)
        accepts_pix: product.accepts_pix ?? true,
        accepts_crypto: product.accepts_crypto ?? true,
        accepts_card: product.accepts_card ?? false,
    };

    res.json({ success: true, data: responseData });

  } catch (error) {
    console.error("Erro checkout:", error);
    res.status(500).json({ error: "Erro interno" });
  }
});

// 5. DELETAR
router.delete("/:id", authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const merchantId = req.user.id;
    await db.query("DELETE FROM payment_links WHERE id = $1 AND merchant_id = $2", [id, merchantId]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: "Erro ao deletar" });
  }
});

export default router;