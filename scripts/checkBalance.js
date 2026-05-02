// scripts/checkBalance.js
import "dotenv/config";
import { getMainWallet, getUsdcContract, provider } from "../src/config/wallet.config.js";
import { ethers } from "ethers";

async function check() {
    const wallet = getMainWallet();
    const ethBalance = await provider.getBalance(wallet.address);
    const usdc = getUsdcContract(wallet);
    const usdcBalance = await usdc.balanceOf(wallet.address);

    console.log("--- CARTEIRA MÃE (ADMIN) ---");
    console.log("Endereço:", wallet.address);
    console.log("ETH (Gas):", ethers.formatEther(ethBalance));
    console.log("USDC (Fake):", ethers.formatUnits(usdcBalance, 6)); // Assumindo 6 decimais

    if (ethBalance === 0n) {
        console.log("\n❌ ERRO: Você não tem ETH de teste para pagar o gás!");
    } else {
        console.log("\n✅ Gás OK!");
    }
}
check();