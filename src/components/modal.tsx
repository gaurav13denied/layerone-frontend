"use client";

import { useEffect, type ReactNode } from "react";
import { Icon } from "./icons";

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-end sm:place-items-center">
      <div className="absolute inset-0 bg-black/60 fade" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={title} className="rise relative w-full sm:w-[480px] max-h-[90vh] overflow-y-auto bg-s1 border border-line rounded-t-xl sm:rounded-[10px] p-6">
        <div className="flex items-center gap-3 mb-5">
          <h2 className="font-semibold text-base flex-1">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="grid place-items-center w-9 h-9 rounded-lg text-mut hover:bg-s2 hover:text-fg">
            <Icon name="x" size={19} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
