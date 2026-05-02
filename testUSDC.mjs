import { JsonRpcProvider } from "ethers";
import "dotenv/config";

const provider = new JsonRpcProvider(process.env.ALCHEMY_POLYGON_RPC);

const address = "0xb60590879c5f1a57c7dd6463d49fd39e63c5eccb";

const code = await provider.getCode(address);

console.log("BYTECODE:", code);
