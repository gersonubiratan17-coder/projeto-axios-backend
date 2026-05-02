// src/controllers/admin.controller.js
import { ethers } from "ethers";
import db from "../database/database.js";
import { provider, getHdAccount, getUsdcContract, getMainWallet } from "../config/wallet.config.js";

// =======================================================
// 🆘 EMERGENCY SWEEP (O BOTÃO DE PÂNICO)
// =======================================================
// Use isso se um pagamento ficar travado na carteira temporária.
// Ele ignora taxas, ignora splits e manda TUDO para a carteira Admin.
export async function emergencySweepController(req, res) {
    const { paymentId } = req.body;
    const logPrefix = `[EMERGENCY #${paymentId}]`;

    console.log(`${logPrefix} 🚨 Iniciando resgate de emergência...`);

    try {
        // 1. Busca os dados da carteira do pagamento
        const result = await db.query("SELECT address_derivation_index, receiving_address FROM payments WHERE id = $1", [paymentId]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: "Pagamento não encontrado" });
        }

        const { address_derivation_index, receiving_address } = result.rows[0];

        // 2. Carrega a carteira temporária (Filha)
        const childWallet = getHdAccount(address_derivation_index);
        console.log(`${logPrefix} Carteira Alvo: ${childWallet.address}`);

        // 3. Checa saldo de USDC e POL (Matic)
        const usdcContract = getUsdcContract(childWallet);
        const usdcBalance = await usdcContract.balanceOf(childWallet.address);
        const polBalance = await provider.getBalance(childWallet.address);

        console.log(`${logPrefix} Saldo: ${ethers.formatUnits(usdcBalance, 6)} USDC | ${ethers.formatEther(polBalance)} POL`);

        if (usdcBalance === 0n) {
            return res.status(400).json({ error: "Carteira sem saldo de USDC para resgatar." });
        }

        // 4. Prepara o envio para a Carteira Mestra (Admin)
        // O destino é a própria MAIN WALLET definida no .env
        const mainWallet = getMainWallet();
        const destination = mainWallet.address;

        // 5. Abastecimento de Gas (Se necessário)
        const feeData = await provider.getFeeData();
        const gasPrice = feeData.gasPrice + (feeData.gasPrice * 50n / 100n); // +50% para garantir prioridade

        const estimatedGas = await usdcContract.transfer.estimateGas(destination, usdcBalance);
        const cost = estimatedGas * gasPrice;

        if (polBalance < cost) {
            const missing = cost - polBalance;
            console.log(`${logPrefix} ⛽ Abastecendo emergencialmente: ${ethers.formatEther(missing)} POL`);
            
            // Envia POL da Main para a Child
            const fundingTx = await mainWallet.sendTransaction({
                to: childWallet.address,
                value: missing + ethers.parseEther("0.01"), // Gordura extra
                gasPrice: gasPrice
            });
            await fundingTx.wait();
        }

        // 6. Executa o Saque Total
        console.log(`${logPrefix} 💸 Enviando TUDO para Admin (${destination})...`);
        const sweepTx = await usdcContract.transfer(destination, usdcBalance, { gasPrice });
        const receipt = await sweepTx.wait();

        // 7. Loga no banco que houve intervenção manual
        await db.query(`
            INSERT INTO audit_logs (event_type, message, details)
            VALUES ('EMERGENCY_WITHDRAW', 'Saque manual executado pelo Admin', $1)
        `, [JSON.stringify({ paymentId, tx: receipt.hash, amount: usdcBalance.toString() })]);

        return res.json({
            success: true,
            message: "Fundos resgatados com sucesso para carteira Admin.",
            txHash: receipt.hash
        });

    } catch (error) {
        console.error(`${logPrefix} ❌ Erro Crítico:`, error);
        return res.status(500).json({ error: error.message });
    }
}