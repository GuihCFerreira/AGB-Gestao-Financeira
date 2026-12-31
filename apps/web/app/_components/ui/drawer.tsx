"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { DialogOverlay, DialogPortal } from "./dialog";

interface DrawerContentProps {
  title: string;
  children: ReactNode;
}

/** Conteúdo de um `Dialog` que sobe do rodapé da tela. */
export const DrawerContent = ({ title, children }: DrawerContentProps) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      aria-describedby={undefined}
      className="bg-background data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom fixed inset-x-0 bottom-0 z-50 max-h-[80dvh] overflow-y-auto rounded-t-2xl border-t p-4 pb-8 duration-200"
    >
      <div className="bg-muted mx-auto mb-4 h-1.5 w-12 rounded-full" />
      <DialogPrimitive.Title className="mb-2 px-3 text-lg font-semibold">
        {title}
      </DialogPrimitive.Title>
      {children}
    </DialogPrimitive.Content>
  </DialogPortal>
);
