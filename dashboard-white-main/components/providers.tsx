"use client";
import { Tooltip } from "radix-ui";
import { Toaster } from "sonner";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <Tooltip.Provider delayDuration={250}>
      {children}
      <Toaster
        position="bottom-right"
        toastOptions={{ unstyled: true, classNames: { toast: "flex w-full items-center gap-3 rounded-lg bg-inverse px-4 py-3 text-sm font-medium text-on-inverse shadow-pop", actionButton: "ml-auto underline underline-offset-4" } }}
      />
    </Tooltip.Provider>
  );
}
