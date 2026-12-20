/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  webpack: (config) => {
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      net: false,
      tls: false,
      crypto: false,
    };
    config.externals = [...(config.externals || []), "@x402/evm", "@x402/core/client", "@x402/svm/exact/client", "@x402/evm/exact/client", "@x402/evm/upto/client"];
    return config;
  },
};

export default nextConfig;
