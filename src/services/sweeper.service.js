// src/services/sweeper.service.js
import { ethers } from "ethers";
import db from "../database/database.js";
import {
  provider,
  getMainWallet,
  getHdAccount,
  getUsdcContract,
} from "../config/wallet.config.js";

const MIN_USDC_TO_SWEEP = 0.5; 
const MAX_ATTEMPTS = 5; // Aumentei para 5 tentativas
const RPC_TIMEOUT_MS = 45000; // Aumentei timeout para Polygon

let cachedDecimals = null;
let isRunning = false;

const withTimeout = (promise, ms = RPC_TIMEOUT_MS) => 
  Promise.race([promise, new Promise((_, r) => setTimeout(() => r(new Error("Timeout RPC")), ms))]);

// ==========================================================
// 🧠 LÓGICA DE TAXAS (AGORA BUSCANDO DO DB SE POSSÍVEL)
// ==========================================================
function calculateDynamicFee(amountBrl, merchantFeeConfig) {
  const value = Number(amountBrl);
  
  // Prioridade 1: Configuração específica do Merchant no DB
  if (merchantFeeConfig) return Number(merchantFeeConfig);

  // Prioridade 2: Regras Hardcoded (Fallback)
  // Regra VIP: Vendas >= R$ 4.000 -> Taxa 0.50% (Sua regra antiga, mantida por compatibilidade)
  if (value >= 4000) return 0.50;

  // Padrão
  return 1.99; // Ajustei para o novo padrão que conversamos (pode voltar pra 0.85 se quiser)
}

export async function runSweeper() {
  if (isRunning) return;
  isRunning = true;

  try {
    const client = await db.pool.connect();
    let paymentsToSweep = [];
    
    try {
      await client.query("BEGIN");
      
      // Busca pagamentos pagos mas não varridos
      const query = `
        SELECT 
            p.id, p.address_derivation_index, p.sweep_attempts, p.merchant_id, p.amount_brl,
            m.settlement_address, 
            COALESCE(m.fee_percentage, 1.99) as fee_percentage
        FROM payments p
        LEFT JOIN api_keys k ON p.merchant_id = k.merchant_id
        LEFT JOIN merchants m ON k.owner_merchant_id = m.id
        WHERE p.status = 'paid'
          AND (p.sweep_status IS NULL OR p.sweep_status = 'pending' OR p.sweep_status = 'error')
          AND p.sweep_attempts < $1
        ORDER BY p.id ASC
        LIMIT 5
        FOR UPDATE OF p SKIP LOCKED 
      `;
      
      const result = await client.query(query, [MAX_ATTEMPTS]);
      paymentsToSweep = result.rows;
      
      if (paymentsToSweep.length > 0) {
        const ids = paymentsToSweep.map(p => p.id);
        await client.query(`UPDATE payments SET sweep_status = 'processing', updated_at = NOW() WHERE id = ANY($1::int[])`, [ids]);
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }

    if (paymentsToSweep.length === 0) return;

    console.log(`🧹 Sweeper Polygon: Processando ${paymentsToSweep.length} pagamentos...`);

    for (const payment of paymentsToSweep) {
      await processSingleSweep(payment);
    }

  } catch (globalErr) {
    console.error("❌ Erro Sweeper Loop:", globalErr.message);
  } finally {
    isRunning = false;
  }
}

async function processSingleSweep(payment) {
  const { id, address_derivation_index, sweep_attempts, settlement_address, amount_brl, fee_percentage } = payment;
  const logPrefix = `[Sweep Polygon #${id}]`;

  try {
    // Validação de Destino
    const destinationAddress = settlement_address || process.env.HOT_WALLET_ADDRESS;
    if (!destinationAddress || !ethers.isAddress(destinationAddress)) {
        throw new Error(`Endereço de destino inválido: ${destinationAddress}`);
    }
    
    // --- 1. CÁLCULO ---
    const appliedFeePercent = calculateDynamicFee(amount_brl, fee_percentage);
    
    // Configura Carteiras
    const mainWallet = getMainWallet(); 
    const childWallet = getHdAccount(address_derivation_index);
    const usdcContractChild = getUsdcContract(childWallet);

    // Dados da Blockchain
    if (cachedDecimals === null) cachedDecimals = await withTimeout(usdcContractChild.decimals());
    const balanceAtomic = await withTimeout(usdcContractChild.balanceOf(childWallet.address));
    const balanceFmt = Number(ethers.formatUnits(balanceAtomic, cachedDecimals));

    // --- 2. Validação de Saldo ---
    if (balanceFmt < MIN_USDC_TO_SWEEP) {
      console.warn(`${logPrefix} ⚠️ Saldo insuficiente (${balanceFmt} USDC). Aguardando...`);
      // Não conta como tentativa de erro, apenas volta pra pending
      await updateSweepStatus(id, "pending", null, "Waiting for funds", sweep_attempts); 
      return;
    }

    // --- 3. SPLIT ---
    const feeAmount = balanceFmt * (appliedFeePercent / 100);
    const clientAmount = balanceFmt - feeAmount;
    const clientAmountAtomic = ethers.parseUnits(clientAmount.toFixed(6), cachedDecimals);

    console.log(`${logPrefix} 💰 Split: Nexus(${appliedFeePercent}%) = ${feeAmount.toFixed(2)} | Cliente = ${clientAmount.toFixed(2)}`);

    // --- 4. GAS STRATEGY (POLYGON) ---
    // Polygon precisa de taxas agressivas para não travar
    const feeData = await withTimeout(provider.getFeeData());
    
    // Multiplicador de Segurança: 1.5x o preço atual do Gas
    const safeGasPrice = (feeData.gasPrice || 30000000000n) * 150n / 100n; 
    
    const gasLimitSweep = await withTimeout(
        usdcContractChild.transfer.estimateGas(destinationAddress, clientAmountAtomic)
    ).catch(() => 100000n); // Fallback se estimativa falhar

    const sweepCostPol = gasLimitSweep * safeGasPrice;
    const requiredPol = sweepCostPol + ethers.parseEther("0.02"); // +0.02 POL de margem extra

    // --- 5. FUNDING (Abastecimento) ---
    const childPolBalance = await withTimeout(provider.getBalance(childWallet.address));

    if (childPolBalance < requiredPol) {
      const missingPol = requiredPol - childPolBalance;
      console.log(`${logPrefix} ⛽ Abastecendo: ${ethers.formatEther(missingPol)} POL`);
      
      const fundingTx = await mainWallet.sendTransaction({ 
          to: childWallet.address, 
          value: missingPol,
          gasPrice: safeGasPrice 
      });
      
      console.log(`${logPrefix} Funding TX enviada: ${fundingTx.hash}. Aguardando...`);
      await withTimeout(fundingTx.wait()); // Espera OBRIGATÓRIA antes de tentar o sweep
    }

    // --- 6. ENVIO (SWEEP) ---
    console.log(`${logPrefix} Enviando ${clientAmount.toFixed(2)} USDC para ${destinationAddress}...`);
    
    const sweepTx = await usdcContractChild.transfer(destinationAddress, clientAmountAtomic, {
        gasPrice: safeGasPrice
    });

    console.log(`${logPrefix} Sweep TX: ${sweepTx.hash}`);
    await updateSweepStatus(id, "sweeping", sweepTx.hash, null, sweep_attempts + 1);
    
    const receipt = await withTimeout(sweepTx.wait());

    if (receipt.status === 1) {
      console.log(`${logPrefix} ✅ SUCESSO!`);
      
      // Salva valor líquido enviado
      await db.query(`UPDATE payments SET net_amount_usdc = $1 WHERE id = $2`, [clientAmount.toFixed(6), id]);
      await updateSweepStatus(id, "swept", sweepTx.hash, null, sweep_attempts + 1);
      
      // Log de Auditoria
      await db.query(`
        INSERT INTO audit_logs (event_type, message, details)
        VALUES ($1, $2, $3::jsonb)
      `, ["FUNDS_SETTLED", `Split Realizado (Taxa: ${appliedFeePercent}%)`, JSON.stringify({ 
          paymentId: id, 
          fee: feeAmount,
          client: clientAmount,
          tx: sweepTx.hash 
      })]);
    } else {
      throw new Error("Transação revertida na Blockchain");
    }

  } catch (error) {
    console.error(`${logPrefix} ❌ Erro:`, error.message);
    // Se for erro de rede, não incrementa sweep_attempts para não "matar" o pagamento
    const isNetworkError = error.message.includes("Timeout") || error.message.includes("network");
    const nextAttempts = isNetworkError ? sweep_attempts : sweep_attempts + 1;
    
    await updateSweepStatus(id, "error", null, error.message, nextAttempts);
  }
}

async function updateSweepStatus(id, status, txHash, errorMsg, attempts) {
  await db.query(`UPDATE payments SET sweep_status=$1, sweep_tx_hash=$2, sweep_error=$3, sweep_attempts=$4, updated_at=NOW() WHERE id=$5`, [status, txHash, errorMsg, attempts, id]);
}