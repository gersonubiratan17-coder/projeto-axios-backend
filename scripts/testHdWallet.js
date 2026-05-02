// scripts/testHdWallet.js
import { getAddressAt, getPrivateKeyAt } from "../src/config/hdWallet.js";

console.log("Endereço 0:", getAddressAt(0));
console.log("Endereço 1:", getAddressAt(1));
console.log("Endereço 2:", getAddressAt(2));

console.log("\nPrivate key 0 (NÃO USE EM PRODUÇÃO):");
console.log(getPrivateKeyAt(0));
