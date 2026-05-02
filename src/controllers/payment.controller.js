// src/controllers/payment.controller.js
import db from "../database/database.js";
import { createPayment, findPaymentById, listPaymentsByMerchant } from "../services/payment.service.js";
import { logError } from "../utils/logger.js";

// =========================================================
// HELPER: Formata o objeto do Banco para o Frontend (DTO)
// =========================================================
function formatPaymentResponse(payment, merchantData = null) {
  if (!payment) return null;

  // Lógica de Expiração Visual
  const isPaid = payment.status === 'paid';
  let isExpired = false;
  
  if (!isPaid && payment.expires_at) {
      isExpired = new Date() > new Date(payment.expires_at);
  }

  // Retorna JSON limpo e padronizado
  return {
    id: payment.id,
    merchantId: payment.merchant_id,
    status: isExpired ? 'expired' : payment.status, // pending, paid, expired
    
    // DADOS DE BRANDING
    branding: {
        name: merchantData?.display_name || "Loja Segura",
        color: merchantData?.brand_color || "#4F46E5", // Indigo padrão
        logo: merchantData?.logo_url || null
    },

    amounts: {
        brl: Number(payment.amount_brl),
        usd: Number(payment.amount_usd),
        usdc: Number(payment.amount_usdc),
        usdcAtomic: payment.amount_atomic
    },

    blockchain: {
        address: payment.receiving_address,
        network: "Polygon",
        token: "USDC",
        txHash: payment.transaction_hash || null,
        confirmations: payment.confirmations || 0
    },

    dates: {
        created: payment.created_at,
        expires: payment.expires_at,
        settled: payment.settlement_date
    },

    meta: {
        isPaid,
        isExpired,
        sweepStatus: payment.sweep_status
    }
  };
}

// =========================================================
// 1. CRIAR PAGAMENTO (MODO SIMULAÇÃO ATIVO 🛠️)
// =========================================================
export async function createPaymentController(req, res) {
  try {
    // Pegamos os dados que vêm do Checkout (productId, customer, method)
    // OU os dados que viriam de uma API externa (merchant_id, amount_brl)
    const { merchant_id, amount_brl, productId, customer, method } = req.body;

    console.log("🛠️ [SIMULAÇÃO] Recebido pedido de pagamento:", { productId, email: customer?.email });

    // --- LÓGICA DE SIMULAÇÃO ---
    // Como ainda não integramos a SmartPay, geramos um Pix estático para liberar o Frontend.
    
    // Código Pix de Teste (Válido, do Banco Central)
    const fakePixCode = "00020126580014BR.GOV.BCB.PIX0114+5511999999995204000053039865802BR5913Axios Global6008Brasilia62070503***6304ABCD";

    // Simulamos um delay de rede de 500ms para parecer real
    await new Promise(resolve => setTimeout(resolve, 500));

    return res.status(200).json({
      success: true,
      // Geramos um ID que começa com "sim_" para o getStatus saber que é fake
      payment_id: "sim_" + Date.now(), 
      pix_code: fakePixCode,
      qr_code_base64: null, 
      status: "pending",
      message: "Pagamento Simulado Gerado com Sucesso"
    });

    /* // --- LÓGICA REAL (COMENTADA ATÉ INTEGRAÇÃO) ---
    // Quando for integrar a SmartPay, descomente isso e remova a simulação acima.
    
    if (req.merchant_id && req.merchant_id !== merchant_id) {
        return res.status(403).json({ 
            success: false, 
            error: "Merchant ID divergente." 
        });
    }
    const payment = await createPayment(merchant_id || 1, amount_brl || 100); // Fallback para teste
    return res.status(201).json({
      success: true,
      message: "Pagamento criado com sucesso",
      data: formatPaymentResponse(payment)
    });
    */

  } catch (error) {
    logError("Create Payment Error:", error);
    // Retornamos erro formatado
    return res.status(500).json({ success: false, error: "Erro interno ao processar" });
  }
}

// =========================================================
// 2. BUSCAR STATUS (Polling do Checkout)
// =========================================================
export async function getPaymentStatus(req, res) {
  try {
    const { id } = req.params;

    // --- SUPORTE A SIMULAÇÃO ---
    // Se o ID for de simulação, retornamos pendente imediatamente
    // para não dar erro 404 no banco de dados.
    if (id && id.startsWith("sim_")) {
        return res.json({ 
            success: true, 
            data: { status: "pending", simulated: true } 
        });
    }

    // --- LÓGICA REAL ---
    const payment = await findPaymentById(id);
    
    if (!payment) {
        return res.status(404).json({ success: false, error: "Pagamento não encontrado" });
    }

    // Busca dados de branding para o checkout
    let merchantData = null;
    try {
        const merchRes = await db.query(`
            SELECT m.display_name, m.brand_color, m.logo_url
            FROM merchants m
            JOIN api_keys k ON k.owner_merchant_id = m.id
            WHERE k.merchant_id = $1
            LIMIT 1
        `, [payment.merchant_id]);
        
        if (merchRes.rows.length > 0) {
            merchantData = merchRes.rows[0];
        }
    } catch (err) {
        console.warn("Falha ao buscar branding:", err.message);
    }

    return res.json({
      success: true,
      data: formatPaymentResponse(payment, merchantData)
    });

  } catch (err) {
    logError("Get Status Error:", err);
    return res.status(500).json({ success: false, error: "Erro interno" });
  }
}

// =========================================================
// 3. DETALHES COMPLETOS (Admin/Dashboard)
// =========================================================
export async function getPaymentDetails(req, res) {
  try {
    const payment = await findPaymentById(req.params.id);
    
    if (!payment) {
        return res.status(404).json({ success: false, error: "Não encontrado" });
    }
    
    return res.json({
      success: true,
      data: formatPaymentResponse(payment)
    });

  } catch (err) {
    logError("Get Details Error:", err);
    return res.status(500).json({ success: false, error: "Erro interno" });
  }
}

// =========================================================
// 4. LISTAR PAGAMENTOS (Dashboard)
// =========================================================
export async function listPaymentsController(req, res) {
  try {
    // Busca ID público via owner_id do token
    const keyRes = await db.query(
        `SELECT merchant_id FROM api_keys WHERE owner_merchant_id = $1 LIMIT 1`, 
        [req.owner_merchant_id]
    );

    if (keyRes.rows.length === 0) {
        return res.json({ success: true, data: [] }); 
    }

    const publicId = keyRes.rows[0].merchant_id;
    
    const payments = await listPaymentsByMerchant(publicId);

    // Formata para tabela do dashboard
    const formatted = payments.map(p => ({
        id: p.id,
        merchantId: p.merchant_id,
        amount: `R$ ${Number(p.amount_brl).toFixed(2)}`,
        usdc: `${Number(p.amount_usdc).toFixed(2)} USDC`,
        status: p.status,
        date: p.created_at,
        hash: p.transaction_hash,
        sweep: p.sweep_status
    }));

    return res.json({
      success: true,
      data: formatted
    });

  } catch (error) {
    logError("List Payments Error:", error);
    return res.status(500).json({ success: false, error: "Erro ao listar pagamentos" });
  }
}