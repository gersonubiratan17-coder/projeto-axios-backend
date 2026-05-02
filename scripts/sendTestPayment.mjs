// ===============================
// Carrega o .env antes de tudo
// ===============================
import "dotenv/config";

import { JsonRpcProvider, Wallet, Contract, parseUnits } from "ethers";

// ===============================
// ENV
// ===============================
const RPC_URL = process.env.ALCHEMY_SEPOLIA_RPC;
const PRIVATE_KEY = process.env.HOT_WALLET_PRIVATE_KEY;
const USDC_ADDRESS = process.env.USDC_CONTRACT?.toLowerCase();

// Endereço de destino para testar o envio
// (pode ser qualquer endereço real SEPOLIA)
const TO_ADDRESS = "0xf6d7efbe6172447643f1541caed0b1598d2fc45e"; // pode ser sua hot wallet mesmo

// Valor a enviar (USDC)
const AMOUNT_USDC = "1.0";

// ===============================
// Valida ENV
// ===============================
if (!RPC_URL) {
  console.error("❌ ALCHEMY_SEPOLIA_RPC não definido no .env");
  process.exit(1);
}

if (!PRIVATE_KEY) {
  console.error("❌ HOT_WALLET_PRIVATE_KEY não definido no .env");
  process.exit(1);
}

if (!USDC_ADDRESS) {
  console.error("❌ USDC_CONTRACT não definido no .env");
  process.exit(1);
}

// ===============================
// ABI mínima do USDC
// ===============================
const ERC20_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function transfer(address to, uint256 value) returns (bool)",
];

// ===============================
// MAIN
// ===============================
async function main() {
  console.log("🔌 Conectando na rede SEPOLIA...");
  const provider = new JsonRpcProvider(RPC_URL);

  const wallet = new Wallet(PRIVATE_KEY, provider);
  console.log("👛 Hot wallet:", wallet.address);

  console.log("🔍 USDC:", USDC_ADDRESS);

  const usdc = new Contract(USDC_ADDRESS, ERC20_ABI, wallet);

  // Ler saldo
  try {
    const balance = await usdc.balanceOf(wallet.address);
    console.log("💰 Saldo USDC:", balance.toString());
  } catch (err) {
    console.error("❌ ERRO ao ler saldo do USDC:", err);
    return;
  }

  // Envio do pagamento
  try {
    const amountAtomic = parseUnits(AMOUNT_USDC, 6); // USDC = 6 decimais

    console.log(`🚀 Enviando ${AMOUNT_USDC} USDC para ${TO_ADDRESS}...`);

    const tx = await usdc.transfer(TO_ADDRESS, amountAtomic);
    console.log("📤 TX enviada:", tx.hash);

    console.log("⏳ Aguardando confirmação...");
    await tx.wait(1);

    console.log("✅ Transferência confirmada!");
  } catch (err) {
    console.error("❌ ERRO ao enviar USDC:", err);
  }
}

main();
