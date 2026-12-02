import { Router } from "express";
import * as c from "../controllers/contasReceberController";
import { asyncHandler } from "../middlewares/asyncHandler";
import { requireAuth } from "../middlewares/requireAuth";
import { requirePermissao } from "../middlewares/requirePermissao";

export const contasReceberRoutes = Router();

contasReceberRoutes.use(requireAuth);
contasReceberRoutes.get("/resumo", requirePermissao("financeiro", "ver"), asyncHandler(c.resumo));
contasReceberRoutes.get("/", requirePermissao("financeiro", "ver"), asyncHandler(c.listar));
contasReceberRoutes.post("/", requirePermissao("financeiro", "criar"), asyncHandler(c.criar));
contasReceberRoutes.patch("/:id", requirePermissao("financeiro", "editar"), asyncHandler(c.atualizar));
contasReceberRoutes.patch("/:id/receber", requirePermissao("financeiro", "editar"), asyncHandler(c.receber));
contasReceberRoutes.patch("/:id/reabrir", requirePermissao("financeiro", "editar"), asyncHandler(c.reabrir));
contasReceberRoutes.delete("/:id", requirePermissao("financeiro", "apagar"), asyncHandler(c.remover));
