---
name: GIBEI UISI v2
description: Sistem visual implementasi Next.js publik dan admin saat ini.
colors:
  primary: "#006194"
  primary-hover: "#004f7b"
  primary-soft: "#f0f7ff"
  ink: "#0f172a"
  text: "#475569"
  muted: "#64748b"
  line: "#e7edf4"
  surface: "#f8fafc"
  white: "#ffffff"
  success: "#047857"
typography:
  display:
    fontFamily: "Plus Jakarta Sans, Arial, sans-serif"
    fontSize: "52px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-1.3px"
  headline:
    fontFamily: "Plus Jakarta Sans, Arial, sans-serif"
    fontSize: "clamp(27px, 3.2vw, 36px)"
    fontWeight: 750
    lineHeight: 1.3
  body:
    fontFamily: "Inter, Arial, sans-serif"
    fontSize: "16px"
    lineHeight: 1.65
  label:
    fontFamily: "Inter, Arial, sans-serif"
    fontSize: "12px"
    fontWeight: 700
    letterSpacing: "1.6px"
rounded:
  field: "8px"
  button: "12px"
  card: "16px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.white}"
    rounded: "{rounded.button}"
    padding: "12px 22px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-secondary:
    backgroundColor: "{colors.white}"
    textColor: "#334155"
    rounded: "{rounded.button}"
    padding: "12px 22px"
---

# GIBEI UISI v2

<!-- impeccable:design-map -->
Name: GIBEI UISI v2
Colors: primary #006194, primary-hover #004f7b, primary-soft #f0f7ff, ink #0f172a, text #475569, muted #64748b, line #e7edf4, surface #f8fafc, white #ffffff, success #047857
Fonts: Plus Jakarta Sans (display, headline); Inter (body, label)
Spacing: sm 8px, md 16px, lg 24px, xl 32px
Radius: field 8px, button 12px, card 16px
Don't:
- Don't menganggap data contoh, kontak sementara atau hasil lab sebagai fakta
- Don't mengubah gaya menjadi v1 hanya karena membaca arsip T009.
Do:
- Do pertahankan identitas v2 dan token source saat refinement.
- Do uji keyboard, responsive dan aksesibilitas setelah perubahan tampilan.
Full: .impeccable/design-full.md (read a section when you need its detail)
