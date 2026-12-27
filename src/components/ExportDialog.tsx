"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Share2, X } from "lucide-react";
import { drawSpellCard, spellFilename } from "./spellCard";
import css from "./SpellExport.module.css";

type Props = { art: HTMLCanvasElement; initialName?: string; close: () => void };
type Download = { url: string; file: File; shareable: boolean };

export default function ExportDialog({ art, initialName, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const [name, setName] = useState(initialName ?? "");
  const [inkOnly, setInkOnly] = useState(false);
  const [image, setImage] = useState<Download | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  useEffect(() => {
    let disposed = false;
    let url: string | undefined;
    const timer = window.setTimeout(async () => {
      await document.fonts.ready;
      if (disposed) return;
      const canvas = preview.current!;
      try {
        drawSpellCard(canvas, art, name, inkOnly);
        canvas.toBlob((blob) => {
          if (disposed) return;
          if (!blob) {
            setMessage("Could not create a PNG. Try again with a smaller drawing.");
            return;
          }
          url = URL.createObjectURL(blob);
          const file = new File([blob], spellFilename(name, inkOnly), { type: "image/png" });
          setImage({ url, file, shareable: !!navigator.canShare?.({ files: [file] }) });
        }, "image/png");
      } catch {
        setMessage("This drawing could not be exported. Try a new sketch.");
      }
    }, 100);
    return () => {
      disposed = true;
      clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [art, inkOnly, name]);

  function refresh() {
    setImage(null);
    setMessage("");
  }

  async function share() {
    if (!image) return;
    try {
      await navigator.share({ files: [image.file] });
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) {
        setMessage("Sharing is unavailable here. Download the PNG instead.");
      }
    }
  }

  return createPortal(
    <dialog ref={dialog} className={css.dialog} aria-labelledby="export-heading"
      onKeyDown={(e) => e.stopPropagation()} onCancel={close}
      onClick={(e) => { if (e.target === dialog.current) close(); }}>
      <div className={css.sheet}>
        <header>
          <h2 id="export-heading">Export your spell</h2>
          <button type="button" aria-label="Close export" onClick={close}><X size={19} /></button>
        </header>
        <div className={css.columns}>
          <div className={css.preview} data-transparent={inkOnly}>
            <canvas ref={preview} aria-label="Spell export preview" />
          </div>
          <div className={css.options}>
            <label htmlFor="spell-name">Spell name</label>
            <input id="spell-name" type="text" placeholder="Untitled spell" maxLength={40} value={name}
              onChange={(e) => { refresh(); setName(e.target.value); }} />
            <fieldset>
              <legend>PNG style</legend>
              <label><input type="radio" name="style" checked={!inkOnly}
                onChange={() => { refresh(); setInkOnly(false); }} /> Parchment card</label>
              <label><input type="radio" name="style" checked={inkOnly}
                onChange={() => { refresh(); setInkOnly(true); }} /> Transparent ink</label>
            </fieldset>
            <p>{inkOnly ? "Just your drawing, without the name or background." : "A 1200 × 1440 keepsake with your spell name."} Created on this device.</p>
            <div className={css.actions}>
              <a href={image?.url} download={image?.file.name} aria-disabled={!image}>
                <Download size={17} /> Download PNG
              </a>
              {image?.shareable && <button type="button" onClick={share} aria-label="Share PNG"><Share2 size={18} /></button>}
            </div>
            <p role="status">{message || (!image ? "Preparing PNG…" : "")}</p>
          </div>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
