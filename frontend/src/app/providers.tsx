"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { WagmiProvider } from "wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { config } from "@/config/wagmi";
import { CheckCircle2, AlertCircle, X, ExternalLink } from "lucide-react";

interface Toast {
  id: string;
  type: "success" | "error" | "info";
  title: string;
  message?: string;
  hash?: string;
}

interface ToastContextType {
  toast: (toast: Omit<Toast, "id">) => void;
}

const ToastContext = createContext<ToastContextType>({ toast: () => {} });

export const useToast = () => useContext(ToastContext);

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        refetchInterval: 3000, // Automatic live refetch every 3s
      },
    },
  }));
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = (t: Omit<Toast, "id">) => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { ...t, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 5000);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <ToastContext.Provider value={{ toast: addToast }}>
          {children}
          {/* Toast Container */}
          <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
            {toasts.map((t) => (
              <div
                key={t.id}
                className={`pointer-events-auto flex items-start gap-3 p-4 rounded-xl border shadow-2xl backdrop-blur-md transition-all duration-300 animate-in slide-in-from-bottom-2 ${
                  t.type === "success"
                    ? "bg-surface-card/95 border-profit/30 text-white"
                    : t.type === "error"
                    ? "bg-surface-card/95 border-loss/30 text-white"
                    : "bg-surface-card/95 border-primary/30 text-white"
                }`}
              >
                {t.type === "success" ? (
                  <CheckCircle2 className="w-5 h-5 text-profit shrink-0 mt-0.5" />
                ) : t.type === "error" ? (
                  <AlertCircle className="w-5 h-5 text-loss shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold">{t.title}</div>
                  {t.message && (
                    <div className="text-xs text-gray-400 mt-0.5 break-words">
                      {t.message}
                    </div>
                  )}
                  {t.hash && (
                    <div className="text-xs text-blue-400 font-mono mt-1">
                      Tx: {t.hash.slice(0, 10)}...{t.hash.slice(-8)}
                    </div>
                  )}
                </div>
                <button
                  onClick={() => removeToast(t.id)}
                  className="text-gray-400 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </ToastContext.Provider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
