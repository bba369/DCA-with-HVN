import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";

// High durability price fetching from multiple APIs (avoid CORS & client rate limits)
const fetchPrices = async () => {
  try {
    const res = await fetch("https://api.coincap.io/v2/assets?limit=100", {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
      }
    });
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const json = await res.json();
    if (json && json.data) {
      return json.data;
    }
  } catch (err: any) {
    if (err.code === 'ENOTFOUND' || err.message?.includes('fetch failed')) {
      // Quietly log without triggering a noisy stack trace for sandboxed offline environments
      console.log("Backend notice: Coincap API is offline or unreachable via sandboxed environment network.");
    } else {
      console.error("Backend price pull error from Coincap:", err.message || err);
    }
  }

  // Fallback: Binance API is extremely reliable as a backup with no key requirements
  try {
    const binanceRes = await fetch("https://api.binance.com/api/v3/ticker/price");
    if (binanceRes.ok) {
      const data = await binanceRes.json();
      if (Array.isArray(data)) {
        return data
          .filter((item: any) => item.symbol.endsWith("USDT"))
          .map((item: any) => {
            const symbol = item.symbol.replace("USDT", "");
            return {
              symbol,
              priceUsd: item.price
            };
          });
      }
    }
  } catch (binanceErr: any) {
    if (binanceErr.code === 'ENOTFOUND' || binanceErr.message?.includes('fetch failed')) {
      console.log("Backend notice: Binance API is offline or unreachable via sandboxed environment network.");
    } else {
      console.error("Backend price fallback error from Binance:", binanceErr.message || binanceErr);
    }
  }
  return null;
};

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Add API Router first
  app.get("/api/market-prices", async (req, res) => {
    const data = await fetchPrices();
    if (data) {
      res.json({ success: true, data });
    } else {
      res.status(500).json({ success: false, error: "Failed to fetch prices from available APIs." });
    }
  });

  // Vite middleware for development vs static serve for production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
