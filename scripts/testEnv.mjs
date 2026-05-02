import dotenv from "dotenv";
dotenv.config();

console.log("SEPOLIA RPC:", process.env.ALCHEMY_SEPOLIA_RPC);
console.log("USDC:", process.env.USDC_CONTRACT);
console.log("PRIVATE:", process.env.HOT_WALLET_PRIVATE_KEY);
