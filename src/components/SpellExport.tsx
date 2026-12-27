"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Download } from "lucide-react";
import css from "./SpellExport.module.css";

const ExportDialog = dynamic(() => import("./ExportDialog"), { ssr: false });

type Props = {
  disabled?: boolean;
  capture: () => HTMLCanvasElement | Promise<HTMLCanvasElement>;
  name?: string;
};

export default function SpellExport({ disabled, capture, name }: Props) {
  const [art, setArt] = useState<HTMLCanvasElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function prepare() {
    setFailed(false);
    setBusy(true);
    try {
      setArt(await capture());
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label="Export spell" title="Export spell as PNG"
        disabled={disabled || busy} onClick={prepare}>
        <Download size={16} aria-hidden="true" /><span className={name ? undefined : css.name}>{busy ? "Preparing…" : name ? "Export seal" : "Export"}</span>
      </button>
      {failed && <span role="alert">Could not load the artwork. Try again.</span>}
      {art && <ExportDialog art={art} initialName={name} close={() => setArt(null)} />}
    </>
  );
}
