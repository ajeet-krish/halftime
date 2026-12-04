import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
import rpcHandler from "./api/rpc.js";
import predictionHandler from "./api/prediction.js";
import polymarketHandler from "./api/polymarket.js";
import polymarketPositionsHandler from "./api/polymarket-positions.js";

function localApiProxy(): Plugin {
  return {
    name: "halftime-local-api-proxy",
    configureServer(server) {
      server.middlewares.use("/api/rpc", (req, res, next) => {
        if (req.method !== "POST") {
          next();
          return;
        }
        void rpcHandler(req, res);
      });
      server.middlewares.use("/api/prediction", (req, res, next) => {
        if (req.method !== "GET") {
          next();
          return;
        }
        void predictionHandler(req, res);
      });
      server.middlewares.use("/api/polymarket", (req, res, next) => {
        if (req.method !== "GET") {
          next();
          return;
        }
        void polymarketHandler(req, res);
      });
      server.middlewares.use("/api/polymarket-positions", (req, res, next) => {
        if (req.method !== "GET") {
          next();
          return;
        }
        void polymarketPositionsHandler(req, res);
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  if (env.HELIUS_API_KEY && !process.env.HELIUS_API_KEY) {
    process.env.HELIUS_API_KEY = env.HELIUS_API_KEY;
  }
  if (env.JUPITER_API_KEY && !process.env.JUPITER_API_KEY) {
    process.env.JUPITER_API_KEY = env.JUPITER_API_KEY;
  }
  return {
    plugins: [react(), localApiProxy()],
  };
});
