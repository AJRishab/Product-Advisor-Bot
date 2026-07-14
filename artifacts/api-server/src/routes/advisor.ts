import { Router, type IRouter } from "express";
import {
  ListProductsResponse,
  RecommendProductsBody,
  RecommendProductsResponse,
} from "@workspace/api-zod";
import { products, getRecommendation } from "../lib/recommend";

const router: IRouter = Router();

router.get("/products", (_req, res): void => {
  res.json(ListProductsResponse.parse(products));
});

router.post("/recommend", async (req, res): Promise<void> => {
  const parsed = RecommendProductsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { message, history } = parsed.data;

  const result = await getRecommendation(message, history ?? []);

  res.json(RecommendProductsResponse.parse(result));
});

export default router;
