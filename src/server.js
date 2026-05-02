// src/server.js
import express from "express";
import cors from "cors";
import helmet from "helmet";
import http from "http";
import "dotenv/config";

import { printStartupBanner } from "./utils/logger.js";
import db from "./database/database.js";
import { runSweeper } from "./services/sweeper.service.js";
import { startPaymentMonitorForPayment } from "./services/payment.monitor.js";
import { runWebhookRetry } from "./services/webhook.retry.js";
// ✅ IMPORTAÇÃO DO ROBÔ DE VENDAS
import { startRecoveryWorker } from "./services/recovery.worker.js";

// ==========================================
// IMPORTAÇÃO DAS ROTAS
// ==========================================
import paymentRoutes from "./routes/payment.routes.js";
import webhookRoutes from "./routes/webhook.routes.js";
import conversionRoutes from "./routes/conversion.routes.js";
import healthRoutes from "./routes/health.routes.js";
import walletRoutes from "./routes/wallet.routes.js";
import keysRoutes from "./routes/keys.routes.js";
import authRoutes from "./routes/auth.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import linkRoutes from "./routes/paymentLink.routes.js"; 
import settingsRoutes from "./routes/settings.routes.js";

// ✅ NOVAS ROTAS DE INTELIGÊNCIA
import analyticsRoutes from "./routes/analytics.routes.js";
import recoveryRoutes from "./routes/recovery.routes.js";

// Configuração Global BigInt (para não dar erro com números gigantes do banco)
BigInt.prototype.toJSON = function () { return this.toString(); };

const app = express();

// ==========================================
// MIDDLEWARES DE SEGURANÇA
// ==========================================
app.use(helmet());

const allowedOrigins = process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(",") : "*";
app.use(cors({ origin: allowedOrigins }));

app.use(express.json({
  limit: "1mb",
  verify: (req, res, buf) => { req.rawBody = buf; },
}));

// Timeout de segurança para requisições travadas
app.use((req, res, next) => {
  res.setTimeout(30000, () => {
    if (!res.headersSent) {
      res.status(408).json({ error: "Request Timeout" });
    }
  });
  next();
});

// ==========================================
// REGISTRO DAS ROTAS
// ==========================================

// Autenticação e Admin
app.use("/auth", authRoutes);
app.use("/admin", adminRoutes);

// Produtos e Configurações
app.use("/payment-links", linkRoutes);      
app.use("/settings", settingsRoutes);

// ✅ INTELIGÊNCIA (HEATMAP E RECUPERAÇÃO)
app.use("/analytics", analyticsRoutes);
app.use("/recovery", recoveryRoutes);

// Pagamentos e Core
app.use("/payment", paymentRoutes);
app.use("/webhook", webhookRoutes);
app.use("/convert", conversionRoutes);
app.use("/health", healthRoutes);
app.use("/wallet", walletRoutes);
app.use("/keys", keysRoutes);

// Rota raiz para teste de saúde
app.get("/", (req, res) => res.send("Nexus Gateway Enterprise — Online & Intelligent"));

// ==========================================
// CONTROLE DE BACKGROUND JOBS
// ==========================================
let sweeperTimeout = null;
let retryTimeout = null;
let isShuttingDown = false;

async function scheduleSweeper() {
    if (isShuttingDown) return;
    try {
        await runSweeper();
    } catch (err) {
        console.error("⚠️ Erro no ciclo do Sweeper:", err);
    } finally {
        if (!isShuttingDown) {
            sweeperTimeout = setTimeout(scheduleSweeper, 60 * 1000);
        }
    }
}

async function scheduleRetry() {
    if (isShuttingDown) return;
    try {
        await runWebhookRetry();
    } catch (err) {
        console.error("⚠️ Erro no ciclo de Retry:", err);
    } finally {
        if (!isShuttingDown) {
            retryTimeout = setTimeout(scheduleRetry, 60 * 1000); 
        }
    }
}

async function restoreActiveMonitors() {
    try {
        const result = await db.query(`SELECT * FROM payments WHERE status = 'pending' AND expires_at > NOW()`);
        if (result.rows.length === 0) return;

        console.log(`♻️  Restaurando ${result.rows.length} monitores...`);
        
        for (const payment of result.rows) {
            startPaymentMonitorForPayment(payment).catch(() => {});
        }
    } catch (err) {
        console.error("❌ Falha restore:", err.message);
    }
}

// ==========================================
// INICIALIZAÇÃO DO SERVIDOR
// ==========================================
let PORT = Number(process.env.PORT) || 3000; 
const server = http.createServer(app);

async function startServer() {
  try {
    await db.ready;
    console.log("🐘 DB Conectado com sucesso.");

    const listen = (port) => {
        server.listen(port, async () => {
            printStartupBanner({ 
                port: port, 
                dbStatus: "Conectado",
                wsStatus: "Ativo (Monitor Híbrido)" 
            });
            
            await restoreActiveMonitors();
            
            // Inicia os robôs de limpeza e retry
            sweeperTimeout = setTimeout(scheduleSweeper, 5000);
            retryTimeout = setTimeout(scheduleRetry, 10000);

            // ✅ INICIA O ROBÔ DE RECUPERAÇÃO DE VENDAS
            startRecoveryWorker();
        });
    };

    server.on('error', (e) => {
        if (e.code === 'EADDRINUSE') {
            console.log(`⚠️ Porta ${PORT} ocupada. Tentando porta ${PORT + 1}...`);
            PORT++;
            server.close();
            listen(PORT);
        } else {
            console.error("❌ Erro desconhecido no servidor:", e);
        }
    });

    listen(PORT);

  } catch (err) {
    console.error("❌ Falha fatal ao iniciar servidor:", err);
    process.exit(1);
  }
}

// Encerramento Gracioso (Graceful Shutdown)
async function gracefulShutdown(signal) {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`\n🛑 Recebido ${signal}. Iniciando Graceful Shutdown...`);

    if (sweeperTimeout) clearTimeout(sweeperTimeout);
    if (retryTimeout) clearTimeout(retryTimeout);

    server.close(async () => {
        console.log("🔌 Servidor HTTP fechado.");
        try {
            await db.pool.end();
            console.log("🐘 Conexões DB encerradas.");
            process.exit(0);
        } catch (err) {
            console.error("Erro ao fechar DB:", err);
            process.exit(1);
        }
    });

    setTimeout(() => {
        console.error("💀 Forçando encerramento (timeout).");
        process.exit(1);
    }, 10000);
}

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

startServer();