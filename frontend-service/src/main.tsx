import "./index.css";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";
import { Toaster } from "sonner";

import { AppLayout } from "@/components/layout";
import { TooltipProvider } from "@/components/ui/overlays";
import { HistoryPage } from "@/features/history/history-page";
import { MockEditorPage } from "@/features/mocks/mock-editor-page";
import { MocksPage } from "@/features/mocks/mocks-page";
import { useTheme } from "@/hooks/use-theme";

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 5_000, refetchOnWindowFocus: true, retry: 1 } },
});

const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <Navigate to="/mocks" replace /> },
      { path: "mocks", element: <MocksPage /> },
      { path: "mocks/new", element: <MockEditorPage /> },
      { path: "mocks/:id", element: <MockEditorPage /> },
      { path: "history", element: <HistoryPage /> },
      { path: "history/:logId", element: <HistoryPage /> },
      { path: "*", element: <Navigate to="/mocks" replace /> },
    ],
  },
]);

function ThemedToaster() {
  const { theme } = useTheme();
  return <Toaster theme={theme} position="bottom-right" richColors closeButton />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={300}>
        <RouterProvider router={router} />
        <ThemedToaster />
      </TooltipProvider>
    </QueryClientProvider>
  </StrictMode>,
);
