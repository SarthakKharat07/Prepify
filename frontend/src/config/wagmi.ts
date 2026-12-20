import { http, createConfig } from "wagmi";
import { localhost } from "wagmi/chains";
import { injected } from "wagmi/connectors";

export const anvilChain = {
  ...localhost,
  id: 31337,
  name: "Anvil Localhost",
  rpcUrls: {
    default: {
      http: ["http://127.0.0.1:8545"],
    },
    public: {
      http: ["http://127.0.0.1:8545"],
    },
  },
} as const;

export const config = createConfig({
  chains: [anvilChain],
  connectors: [
    injected(),
  ],
  transports: {
    [anvilChain.id]: http("http://127.0.0.1:8545"),
  },
  ssr: true,
});
