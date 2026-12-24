import type { ReactNode } from "react";
import { Logo } from "@kuracode/ui";

/** The frame around the few pages that aren't the library. */
export function Page({ narrow = false, action, children }: { narrow?: boolean; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="kura page" data-theme="system" data-narrow={narrow || undefined}>
      <header className="page-head">
        <a href="/" className="page-brand"><Logo size={26} /><span>KuraCode</span></a>
        {action}
      </header>
      <main>{children}</main>
    </div>
  );
}
