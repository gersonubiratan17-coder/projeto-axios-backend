import { Router } from "express";
import { emergencySweepController } from "../controllers/admin.controller.js";

const router = Router();

// Middleware de segurança (Simulado - depois você coloca sua autenticação real aqui)
// Isso garante que apenas VOCÊ possa chamar essa rota
const adminMiddleware = (req, res, next) => {
    const adminKey = req.headers["x-admin-key"];
    if (adminKey !== process.env.ADMIN_SECRET_KEY) {
        return res.status(403).json({ error: "Acesso negado: Apenas Admin." });
    }
    next();
};

// Rota de Pânico: POST /admin/emergency-sweep
router.post("/emergency-sweep", adminMiddleware, emergencySweepController);

export default router;