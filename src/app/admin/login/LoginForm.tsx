"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { login, type AdminActionState } from "./actions";
import styles from "./login.module.css";
import type { LoginCaptcha } from "@/lib/security/auth-captcha";
import { TurnstileChallenge } from "./TurnstileChallenge";

const initialState: AdminActionState = {};

export default function AdminLoginForm({
  captcha,
  nonce,
}: {
  captcha: LoginCaptcha;
  nonce?: string;
}) {
  const [state, formAction, isPending] = useActionState(login, initialState);
  const [email, setEmail] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaStatus, setCaptchaStatus] = useState(
    "Selesaikan verifikasi keamanan.",
  );
  const unavailable = captcha.kind === "unavailable";

  return (
    <main className={styles.page}>
      <div className={styles.layout}>
        <div className={styles.intro}>
          <Link
            href="/"
            className={styles.wordmark}
            aria-label="GIBEI UISI: kembali ke beranda"
          >
            GIBEI <span>UISI</span>
          </Link>
          <p className={styles.statement}>
            Kelola konten
            <br />
            beranda GIBEI.
          </p>
          <p className={styles.description}>
            Divisi, pengurus, riset, dan dokumentasi dalam satu ruang
            pengelolaan.
          </p>
          <Link href="/" className={styles.backLink}>
            Kembali ke beranda
          </Link>
        </div>
        <section className={styles.panel} aria-labelledby="admin-login-title">
          <h1 id="admin-login-title">Masuk ke admin</h1>
          <p className={styles.description}>
            Gunakan akun admin yang sudah diaktifkan untuk melanjutkan.
          </p>
          {unavailable ? (
            <p role="alert" className={styles.error}>
              Login belum tersedia. Konfigurasi keamanan perlu diperiksa oleh
              pengelola.
            </p>
          ) : null}

          {state.error ? (
            <div id="admin-login-error" role="alert" className={styles.error}>
              {state.error}
            </div>
          ) : null}
          {state.success ? (
            <div role="status" className={styles.success}>
              {state.success}
            </div>
          ) : null}

          <form action={formAction} aria-busy={isPending}>
            <fieldset disabled={isPending || unavailable}>
              <legend className="sr-only">Kredensial admin</legend>
              <div>
                <label htmlFor="admin-email">Email</label>
                <input
                  id="admin-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  aria-describedby={
                    state.error ? "admin-login-error" : undefined
                  }
                />
              </div>
              <div>
                <label htmlFor="admin-password">Password</label>
                <div className={styles.passwordField}>
                  <input
                    id="admin-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    maxLength={1024}
                    aria-describedby={
                      state.error ? "admin-login-error" : undefined
                    }
                  />
                  <button
                    type="button"
                    className={styles.visibilityButton}
                    aria-controls="admin-password"
                    aria-pressed={showPassword}
                    aria-label={
                      showPassword
                        ? "Sembunyikan password"
                        : "Tampilkan password"
                    }
                    onClick={() => setShowPassword((visible) => !visible)}
                  >
                    {showPassword ? "Sembunyikan" : "Tampilkan"}
                  </button>
                </div>
              </div>
              {captcha.kind === "turnstile" ? (
                <div className={styles.captchaSection}>
                  <TurnstileChallenge
                    siteKey={captcha.siteKey}
                    nonce={nonce}
                    pending={isPending}
                    onToken={setCaptchaToken}
                    onStatus={setCaptchaStatus}
                  />
                  <input
                    type="hidden"
                    name="captchaToken"
                    value={captchaToken}
                  />
                  <p role="status" className={styles.captchaStatus}>
                    {captchaStatus}
                  </p>
                </div>
              ) : null}
              <button
                type="submit"
                disabled={
                  isPending ||
                  unavailable ||
                  (captcha.kind === "turnstile" && !captchaToken)
                }
                className={styles.submit}
              >
                {isPending ? "Memproses..." : "Masuk"}
              </button>
            </fieldset>
          </form>
          <p className={styles.accessNote}>
            Akses khusus pengelola. Tidak ada pendaftaran akun publik.
          </p>
        </section>
      </div>
    </main>
  );
}
