// src/services/payment.monitor.js
import "dotenv/config";
import { WebSocketProvider, Contract, ethers } from "ethers";
import db from "../database/database.js";
import { provider, USDC_ADDRESS } from "../config/wallet.config.js";
import { dispatchWebhook } from "./webhook.dispatcher.js";

const WSS_URL = process.env.ALCHEMY_SEPOLIA_WSS; 
const USDC_EVENT_ABI = ["event Transfer(address indexed from, address indexed to, uint256 value)"];
const AMOUNT_TOLERANCE = 20n; 

const activeMonitors = new Map();
const MAX_MONITOR_TIME_MS = 2 * 60 * 60 * 1000; 

function stopMonitor(paymentId) {
  const mon = activeMonitors.get(paymentId);
  if (!mon) return;

  if (mon.wsCleanup) {
    try { mon.wsCleanup(); } catch (e) {}
  }
  
  if (mon.intervalId) {
    clearInterval(mon.intervalId);
  }
  activeMonitors.delete(paymentId);
}

async function markAsPaid(paymentId, txHash, val) {
    const check = await db.query("SELECT status FROM payments WHERE id=$1", [paymentId]);
    if (!check.rows.length || check.rows[0].status === 'paid') return;

    await db.query(`
        UPDATE payments SET status='paid', transaction_hash=$1, settlement_date=NOW(), updated_at=NOW()
        WHERE id=$2
    `, [txHash, paymentId]);

    // LOG IMPORTANTE (ESSE FICA)
    await db.query(`INSERT INTO audit_logs (event_type, message, details) VALUES ('MONITOR_PAID', 'Detectado on-chain', $1)`, [JSON.stringify({ paymentId, txHash, val: val.toString() })]);
    console.log(`✅ Pagamento ${paymentId} detectado e confirmado!`);
    
    await dispatchWebhook(paymentId); 
    stopMonitor(paymentId);
}

export async function startPaymentMonitorForPayment(payment) {
  const { id, receiving_address, amount_atomic, expires_at } = payment;
  
  // Se já estiver monitorando, não faz nada e não loga nada (Silencioso)
  if (activeMonitors.has(id)) return;

  const targetAmount = BigInt(amount_atomic || "0");
  const normalizedAddr = receiving_address.toLowerCase();
  
  const now = Date.now();
  const expireTime = expires_at ? new Date(expires_at).getTime() : (now + 15 * 60 * 1000);
  
  if (now > expireTime) return;

  const mon = {
    paymentId: id,
    lastBlock: await provider.getBlockNumber(),
    wsCleanup: null,
    intervalId: null,
    startTime: now
  };

  activeMonitors.set(id, mon);
  
  // LOG REDUZIDO: Apenas se for um monitor novo
  // console.log(`👀 Monitorando ${id}...`); // Comentei para limpar o terminal

  // 1. WebSocket
  if (WSS_URL) {
      try {
          const wsProvider = new WebSocketProvider(WSS_URL);
          const contract = new Contract(USDC_ADDRESS, USDC_EVENT_ABI, wsProvider);
          const filter = contract.filters.Transfer(null, normalizedAddr);

          const listener = async (from, to, value, eventPayload) => {
              try {
                  let finalValue = value;
                  if (typeof finalValue === 'undefined' && eventPayload?.args) {
                      finalValue = eventPayload.args[2];
                  }
                  if (finalValue === undefined || finalValue === null) return; 

                  const val = BigInt(finalValue);
                  if (val + AMOUNT_TOLERANCE >= targetAmount) {
                      const hash = eventPayload?.log?.transactionHash || eventPayload?.transactionHash;
                      await markAsPaid(id, hash, val);
                  }
              } catch (innerErr) {}
          };

          await contract.on(filter, listener);
          mon.wsCleanup = () => {
              contract.off(filter, listener).catch(() => {});
              wsProvider.destroy().catch(() => {});
          };
      } catch (err) {}
  }

  // 2. Polling
  mon.intervalId = setInterval(async () => {
      if (Date.now() > expireTime || Date.now() - mon.startTime > MAX_MONITOR_TIME_MS) {
          stopMonitor(id);
          return;
      }

      try {
          const currentBlock = await provider.getBlockNumber();
          if (currentBlock <= mon.lastBlock) return;

          const logs = await provider.getLogs({
              address: USDC_ADDRESS,
              topics: [
                  ethers.id("Transfer(address,address,uint256)"),
                  null,
                  ethers.zeroPadValue(normalizedAddr, 32)
              ],
              fromBlock: mon.lastBlock,
              toBlock: currentBlock
          });

          mon.lastBlock = currentBlock + 1;

          for (const log of logs) {
              const val = BigInt(log.data);
              if (val + AMOUNT_TOLERANCE >= targetAmount) {
                  await markAsPaid(id, log.transactionHash, val);
                  return; 
              }
          }
      } catch (err) {}
  }, 10000); 
}