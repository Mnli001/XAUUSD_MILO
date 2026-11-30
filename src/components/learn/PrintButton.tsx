"use client";
import { useT } from "../PrefsProvider";

/** Opens the browser's print dialog, where the certificate can also be saved as a PDF. */
export function PrintButton() {
  const t = useT();
  return <button type="button" className="btn" onClick={() => window.print()}>{t("Хэвлэх / PDF хадгалах", "Print / save as PDF")}</button>;
}
