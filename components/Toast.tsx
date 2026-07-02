"use client";

import { useEffect } from "react";
import type { ToastState } from "@/lib/types";

export function Toast({ toast, onDone }: { toast: ToastState; onDone: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onDone, 3500);
    return () => clearTimeout(t);
  }, [toast, onDone]);

  if (!toast) return null;

  const bg =
    toast.type === "success"
      ? "bg-green-600"
      : toast.type === "error"
        ? "bg-red-600"
        : "bg-gray-800";

  return (
    <div className="fixed bottom-4 right-4 z-50 max-w-sm">
      <div
        role="status"
        className={`rounded-lg px-4 py-3 text-sm text-white shadow-lg ${bg}`}
      >
        {toast.msg}
      </div>
    </div>
  );
}

export default Toast;
