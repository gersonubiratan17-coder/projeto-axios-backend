import "dotenv/config";
import { ethers } from "ethers";

const provider = new ethers.JsonRpcProvider(process.env.ALCHEMY_SEPOLIA_RPC);

const address = process.argv[2];

if (!address) {
  console.log("Use: node scripts/getCode.mjs <address>");
  process.exit(1);
}

provider.getCode(address).then(code => {
  console.log("BYTECODE:", code);
}).catch(err => {
  console.error("ERRO:", err);
});
