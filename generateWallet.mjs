import { Wallet } from "ethers";

const wallet = Wallet.createRandom();

console.log("====================================");
console.log("   HOT WALLET GERADA COM SUCESSO");
console.log("====================================");
console.log("Address:", wallet.address);
console.log("Private Key:", wallet.privateKey);
console.log("Mnemonic:", wallet.mnemonic.phrase);
console.log("====================================");
