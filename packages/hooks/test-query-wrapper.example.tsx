// Save as packages/hooks/test/query-wrapper.tsx and use in every hook test:
//   const { result } = renderHook(() => useOrders(), { wrapper: createQueryWrapper() });
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

export function createQueryWrapper() {
  // retries off + no cache between tests: failures surface immediately and tests stay isolated
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}
