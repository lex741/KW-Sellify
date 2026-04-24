import { Router } from "express";
import { HttpError } from "../middleware/errorHandler.js";
import { searchCities, getWarehouses, NovaPoshtaError } from "../services/novaposhtaService.js";

const router = Router();

router.get("/cities", async (req, res, next) => {
    const q = String(req.query.q || "").trim();
    if (q.length < 3) return next(new HttpError(400, "q must be at least 3 chars"));

    try {
        const cities = await searchCities(q);
        res.json({ cities });
    } catch (e) {
        console.warn("[delivery/cities] NP failed:", e?.details || e);
        res.status(503).json({ error: "DELIVERY_SERVICE_UNAVAILABLE" });
    }
});

router.get("/warehouses", async (req, res, next) => {
    const cityRef = String(req.query.cityRef || "").trim();
    const type = String(req.query.type || "").trim().toLowerCase();
    const q = String(req.query.q || "").trim();

    if (!cityRef) return next(new HttpError(400, "cityRef is required"));
    if (type && type !== "warehouse" && type !== "postomat") {
        return next(new HttpError(400, "type must be warehouse or postomat"));
    }

    try {
        const warehouses = await getWarehouses(cityRef, {
            type: type || undefined,
            q: q || undefined,
        });

        res.json({ warehouses });
    } catch (e) {
        const isRate =
            e instanceof NovaPoshtaError &&
            (e.details?.errors || []).some((x) =>
                String(x).toLowerCase().includes("many requests")
            );

        console.warn("[delivery/warehouses] NP failed:", e?.details || e);
        res.status(isRate ? 429 : 503).json({ error: "DELIVERY_SERVICE_UNAVAILABLE" });
    }
});

export default router;