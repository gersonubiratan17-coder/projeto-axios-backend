// src/controllers/wallet.controller.js
import { getMainWallet, getMainWalletInfo, getUsdcContract } from "../config/wallet.config.js";
import { isAddress, parseUnits } from "ethers";
import { logInfo, logError } from "../utils/logger.js";

/**
 * 1 — Informações da hot wallet (Admin)
 */
export async function getWalletInfo(req, res) {
  try {
    const info = await getMainWalletInfo();
    return res.json({ success: true, data: info });
  } catch (err) {
    logError("Erro em getWalletInfo:", err);
    return res.status(500).json({ success: false, error: "Erro interno ao buscar informações da wallet" });
  }
}

/**
 * 2 — Enviar USDC manualmente (Admin Action / Simulação)
 */
export async function postSendUsdc(req, res) {
  try {
    const { to, amount } = req.body;
    const requestor = req.merchant_id || "Unknown"; 

    // Validações
    if (!to || !isAddress(to)) {
      return res.status(400).json({ success: false, error: "Endereço 'to' inválido" });
    }

    const val = Number(amount);
    if (!amount || Number.isNaN(val) || val <= 0) {
      return res.status(400).json({ success: false, error: "Valor 'amount' inválido ou zero" });
    }

    logInfo(`💸 Saque Manual: ${val} USDC para ${to} (User: ${requestor})`);

    // --- LÓGICA DE ENVIO DIRETA (Sem depender de service antigo) ---
    const wallet = getMainWallet();
    const usdc = getUsdcContract(wallet); // Conecta com Signer (Carteira Mãe)

    // Decimais e Saldo
    const decimals = await usdc.decimals();
    const atomicValue = parseUnits(val.toString(), decimals);
    const currentBalance = await usdc.balanceOf(wallet.address);

    if (atomicValue > currentBalance) {
        return res.status(400).json({ success: false, error: "Saldo insuficiente na Carteira Mãe." });
    }

    // Envio
    const tx = await usdc.transfer(to, atomicValue);
    
    // Não esperamos minerar para não travar a API (retornamos o hash)
    // Opcional: Se quiser esperar, use `await tx.wait()`
    
    return res.json({
      success: true,
      message: "Transação enviada para a blockchain",
      data: {
          txHash: tx.hash,
          amount: val,
          to: to
      },
    });

  } catch (err) {
    logError("Erro em postSendUsdc:", err);
    return res.status(500).json({ success: false, error: "Erro interno ao enviar USDC (Gás insuficiente?)" });
  }
}