"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import styles from "./login.module.css";

interface TurnstileApi {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
}
type WidgetWindow = Window & { turnstile?: TurnstileApi };

export function TurnstileChallenge({
  siteKey,
  nonce,
  pending,
  onToken,
  onStatus,
}: {
  siteKey: string;
  nonce?: string;
  pending: boolean;
  onToken: (token: string) => void;
  onStatus: (message: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const wasPending = useRef(false);
  const [ready, setReady] = useState(false);
  const [size, setSize] = useState<"compact" | "flexible" | null>(null);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    // Cloudflare flexible widgets require at least 300px. Observe the actual
    // form column, not the viewport (tablet columns can also be narrow).
    const measure = () => {
      if (element.clientWidth > 0) {
        setSize(element.clientWidth >= 300 ? "flexible" : "compact");
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const api = (window as WidgetWindow).turnstile;
    if (!ready || !api || !host.current || !size) return;
    // A different sized widget must not retain the previous widget's token.
    onToken("");
    onStatus("Selesaikan verifikasi keamanan.");
    const id = api.render(host.current, {
      sitekey: siteKey,
      theme: "light",
      size,
      "response-field": false,
      callback: (token: string) => {
        onToken(token);
        onStatus("Verifikasi selesai. Anda dapat masuk.");
      },
      "expired-callback": () => {
        onToken("");
        onStatus("Verifikasi kedaluwarsa. Selesaikan kembali verifikasi.");
      },
      "error-callback": () => {
        onToken("");
        onStatus(
          "Verifikasi gagal dimuat. Muat ulang halaman untuk mencoba lagi.",
        );
        return true;
      },
      "timeout-callback": () => {
        onToken("");
        onStatus("Verifikasi kehabisan waktu. Coba kembali.");
      },
    });
    widget.current = id;
    return () => {
      api.remove(id);
      widget.current = null;
    };
  }, [ready, siteKey, size, onToken, onStatus]);
  useEffect(() => {
    if (pending) {
      wasPending.current = true;
      return;
    }
    if (!wasPending.current) return;
    wasPending.current = false;
    onToken("");
    onStatus("Selesaikan verifikasi keamanan kembali.");
    const api = (window as WidgetWindow).turnstile;
    if (widget.current && api) api.reset(widget.current);
  }, [pending, onToken, onStatus]);
  return (
    <>
      <Script
        id="admin-turnstile"
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        nonce={nonce}
        strategy="afterInteractive"
        onReady={() => setReady(true)}
        onError={() => {
          onToken("");
          onStatus(
            "Verifikasi gagal dimuat. Muat ulang halaman untuk mencoba lagi.",
          );
        }}
      />
      <div
        ref={host}
        className={styles.captchaWidget}
        data-size={size ?? undefined}
        role="group"
        aria-label="Verifikasi keamanan Turnstile"
      />
    </>
  );
}
