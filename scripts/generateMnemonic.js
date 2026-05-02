import { Wallet } from "ethers";

const wallet = Wallet.createRandom();

console.log("MNEMONIC GERADO:");
console.log(wallet.mnemonic.phrase);
