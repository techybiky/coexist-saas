import { ReactNode } from "react";

export default function Badge({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span className={`tag-label text-xs px-3 py-1 inline-block rounded-sm bg-copper text-paper ${className}`}>
      {children}
    </span>
  );
}
