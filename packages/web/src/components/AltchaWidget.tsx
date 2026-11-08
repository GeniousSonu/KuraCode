import { useEffect, useRef } from "react";
import "altcha";

interface AltchaWidgetProps {
  challengeUrl?: string;
  onVerified?: (payload: string) => void;
  className?: string;
}

export function AltchaWidget({
  challengeUrl = "/api/altcha/challenge",
  onVerified,
  className,
}: AltchaWidgetProps) {
  const widgetRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = widgetRef.current;
    if (!el) return;

    const handleStateChange = (ev: Event) => {
      const customEv = ev as CustomEvent<{ state: string; payload?: string }>;
      if (customEv.detail?.state === "verified" && customEv.detail?.payload) {
        onVerified?.(customEv.detail.payload);
      }
    };

    el.addEventListener("statechange", handleStateChange);
    return () => {
      el.removeEventListener("statechange", handleStateChange);
    };
  }, [onVerified]);

  return (
    <div className={className}>
      {/* @ts-expect-error Custom web component altcha-widget */}
      <altcha-widget
        ref={widgetRef}
        challengeurl={challengeUrl}
        hidefooter="true"
        hidelogo="true"
      />
    </div>
  );
}

