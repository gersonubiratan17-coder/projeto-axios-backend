// scripts/generateWallet.js
import { Wallet } from "ethers";

function generateWallet() {
  const wallet = Wallet.createRandom();

  console.log("===================================");
  console.log("🔥 Nova HOT WALLET gerada!");
  console.log("===================================\n");

  console.log("Endereço (public address) para receber MATIC/USDT:");
  console.log(wallet.address, "\n");

  console.log("⚠️ PRIVATE KEY (NUNCA COMPARTILHAR):");
  console.log(wallet.privateKey, "\n");

  console.log("Guarde essa private key em um lugar SEGURO.");
  console.log("Use ela no .env como WALLET_PRIVATE_KEY.\n");
}

generateWallet();
