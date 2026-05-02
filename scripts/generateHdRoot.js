// scripts/generateHdRoot.js
import { Wallet } from "ethers";

function generateHdRoot() {
  const wallet = Wallet.createRandom();

  console.log("===================================");
  console.log("🔥 HD WALLET ROOT GERADA!");
  console.log("===================================\n");

  console.log("⚠️ FRASE SECRETA (MNEMONIC) – GUARDE EM LOCAL SEGURO:");
  console.log(wallet.mnemonic?.phrase, "\n");

  console.log("Endereço da conta 0 (m/44'/60'/0'/0/0):");
  console.log(wallet.address, "\n");

  console.log("⚠️ NÃO compartilhe essa frase. Quem tiver isso controla TODAS as contas derivadas.");
}

generateHdRoot();
