// src/routes/health.routes.js
import { Router } from "express";
import db from "../database/database.js";
import { provider } from "../config/wallet.config.js";

const router = Router();

router.get("/", async (req, res) => {
  const health = {
    uptime: process.uptime(),
    timestamp: Date.now(),
    status: "OK",
    checks: {
      database: "UNKNOWN",
      blockchain: "UNKNOWN",
    },
  };

  try {
    // 1. Check Banco de Dados (Ping rápido)
    const dbStart = Date.now();
    await db.query("SELECT 1");
    health.checks.database = { status: "UP", latency: `${Date.now() - dbStart}ms` };
  } catch (err) {
    health.status = "DEGRADED";
    health.checks.database = { status: "DOWN", error: err.message };
  }

  try {
    // 2. Check Blockchain (RPC Ping na Polygon)
    const rpcStart = Date.now();
    const block = await provider.getBlockNumber();
    health.checks.blockchain = { 
        status: "UP", 
        blockHeight: block, 
        latency: `${Date.now() - rpcStart}ms` 
    };
  } catch (err) {
    // Se a RPC falhar, o serviço ainda roda, mas degradado
    health.status = "DEGRADED";
    health.checks.blockchain = { status: "DOWN", error: err.message };
  }

  const httpStatus = health.checks.database.status === "DOWN" ? 503 : 200;

  res.status(httpStatus).json(health);
});

export default router;