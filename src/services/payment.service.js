// src/services/payment.service.js
import db from "../database/database.js";
import { convertBRLtoUSDC } from "./price.service.js";
import { getHdAccount } from "../config/wallet.config.js";
import { startPaymentMonitorForPayment } from "./payment.monitor.js";
import { getExpirationTTL } from "../utils/paymentTTL.js";
import { logInfo, logError } from "../utils/logger.js";

// =================================================================
// 🛡️ GERADOR DE ÍNDICE BLINDADO (FAIL-SAFE)
// =================================================================
async function getNextDerivationIndex(client) {
  // 1. Pega o próximo valor da Sequence padrão
  const seqRes = await client.query("SELECT nextval('derivation_index_seq') as next_idx");
  let nextIdx = Number(seqRes.rows[0].next_idx);

  // 2. BLINDAGEM: Verifica qual foi o MAIOR índice REALMENTE usado na tabela
  // Isso protege contra resets acidentais da sequence (backup/restore)
  const maxRes = await client.query("SELECT MAX(address_derivation_index) as max_idx FROM payments");
  const maxUsed = Number(maxRes.rows[0].max_idx) || 0;

  // 3. Se a sequence estiver atrasada (menor que o real), corrigimos na hora
  if (nextIdx <= maxUsed) {
    const newSafeValue = maxUsed + 5; // Pula 5 casas para frente para garantir segurança
    logInfo(`⚠️ ALERTA DE SEGURANÇA: Sequence desincronizada (Seq: ${nextIdx}, Real: ${maxUsed}). Corrigindo para ${newSafeValue}...`);
    
    // Força a sequence do banco a pular para frente
    await client.query(`SELECT setval('derivation_index_seq', ${newSafeValue})`);
    
    // Define o índice atual para o próximo seguro
    nextIdx = newSafeValue + 1;
  }

  return nextIdx;
}

// =================================================================
// 1. CRIAR PAGAMENTO
// =================================================================
export async function createPayment(publicMerchantId, amountBrl) {
  // 1. Cotação e Valores
  const conversion = await convertBRLtoUSDC(amountBrl);
  const { usd_raw, usdc, usdc_atomic } = conversion;
  const ttlSeconds = getExpirationTTL();

  const client = await db.pool.connect();

  try {
    await client.query("BEGIN");

    // 2. Derivação HD Segura
    const derivationIndex = await getNextDerivationIndex(client);
    
    // Gera a carteira baseada no índice único
    const account = getHdAccount(derivationIndex);
    const receivingAddress = account.address.toLowerCase();

    // 3. Inserir Pagamento no Banco
    const insertSQL = `
      INSERT INTO payments (
        merchant_id, amount_brl, amount_usd, amount_usdc, amount_atomic,
        status, address_derivation_index, receiving_address,
        expires_at
      ) VALUES ($1, $2, $3, $4, $5, 'pending', $6, $7, NOW() + ($8 || ' seconds')::interval)
      RETURNING *;
    `;

    const res = await client.query(insertSQL, [
      publicMerchantId, amountBrl, usd_raw, usdc, usdc_atomic,
      derivationIndex, receivingAddress, ttlSeconds
    ]);
    const payment = res.rows[0];

    // 4. Log de Auditoria de Carteira (Para rastreabilidade futura)
    await client.query(
      `INSERT INTO wallet_derivations (payment_id, derivation_index, address) VALUES ($1, $2, $3)`,
      [payment.id, derivationIndex, receivingAddress]
    );

    await client.query("COMMIT");

    logInfo(`Pagamento #${payment.id} criado para ${publicMerchantId} (${amountBrl} BRL) -> Wallet #${derivationIndex}`);

    // 5. Iniciar Monitor (Async - Fire & Forget)
    // Não esperamos o monitor iniciar para responder ao cliente (performance)
    startPaymentMonitorForPayment(payment).catch(err => 
        logError(`Falha ao iniciar monitor imediato #${payment.id}:`, err.message)
    );

    return { ...payment, conversion };

  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

// =================================================================
// 2. BUSCAR POR ID
// =================================================================
export async function findPaymentById(id) {
  const n = Number(id);
  if (isNaN(n)) return null;
  
  // Busca simples
  const res = await db.query("SELECT * FROM payments WHERE id = $1 LIMIT 1", [n]);
  return res.rows[0] || null;
}

// =================================================================
// 3. LISTAR PAGAMENTOS DO MERCHANT
// =================================================================
export async function listPaymentsByMerchant(merchantIdPublico) {
  // Busca as últimas 50 vendas desse merchant
  const res = await db.query(`
    SELECT 
      id, merchant_id, amount_brl, amount_usdc, status, created_at, transaction_hash, sweep_status
    FROM payments 
    WHERE merchant_id = $1
    ORDER BY id DESC
    LIMIT 50
  `, [merchantIdPublico]);
  
  return res.rows;
}