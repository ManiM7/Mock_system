// App entry: data fetching (TanStack Query), pages (React Router) and toast messages.
import "./index.css";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";
import { Toaster } from "sonner";

import { Layout } from "@/components/layout";
import { HistoryPage } from "@/features/history/history-page";
import { MocksPage } from "@/features/mocks/mocks-page";

const queryClient = new QueryClient();

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: "/mocks", element: <MocksPage /> },
      { path: "/history", element: <HistoryPage /> },
      { path: "*", element: <Navigate to="/mocks" replace /> },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster position="bottom-right" richColors closeButton />
    </QueryClientProvider>
  </StrictMode>,
);
