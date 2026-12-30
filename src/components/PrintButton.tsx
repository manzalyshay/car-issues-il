'use client';

import type { CSSProperties, ReactNode } from 'react';

export default function PrintButton({ className, style, children }: { className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <button type="button" className={className} style={style} onClick={() => window.print()}>
      {children}
    </button>
  );
}
