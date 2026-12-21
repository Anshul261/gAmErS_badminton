"use client";

import { useRef, useState } from "react";
import { CameraIcon, CubeIcon, DownloadIcon, HeartFilledIcon, LightningBoltIcon, LockClosedIcon, LoopIcon, RocketIcon, StarFilledIcon, TargetIcon } from "@radix-ui/react-icons";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { CardType, LockedCard, PlayerCard } from "@/lib/player-card";
import { PROVISIONAL_GAMES } from "@/lib/player-stats";

// The card's picture window, in output pixels. The cropped photo is saved at this size.
const OUT_W = 640;
const OUT_H = 480;
const photoKey = (id: string) => `courtside:card-photo:${id}`;

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join("");

/** Mockup storage: cropped photos live in this browser only, until a Supabase bucket exists. */
export function useCardPhotos() {
  const [, setVersion] = useState(0);
  const photo = (id: string) => {
    try { return window.localStorage.getItem(photoKey(id)) ?? undefined; } catch { return undefined; }
  };
  const save = (id: string, url: string | null) => {
    try { if (url) window.localStorage.setItem(photoKey(id), url); else window.localStorage.removeItem(photoKey(id)); } catch { /* storage blocked or full: nothing to show */ }
    setVersion((version) => version + 1);
  };
  return { photo, save };
}

const typeIcon: Record<CardType, typeof TargetIcon> = {
  Clutch: TargetIcon, Power: LightningBoltIcon, Stamina: HeartFilledIcon, Speed: RocketIcon, Flow: LoopIcon, Wall: CubeIcon, Normal: StarFilledIcon,
};

function TypePip({ type, size = "md" }: { type: CardType; size?: "sm" | "md" }) {
  const Icon = typeIcon[type];
  return <span className={`cs-pc-pip is-${size} t-${type.toLowerCase()}`} title={`${type} type`}><Icon aria-hidden="true" /></span>;
}

/** A badminton court seen from above: doubles and singles lines, service lines and the net. */
function CourtLines() {
  return <svg className="cs-pc-court" viewBox="-4 -4 142 69" preserveAspectRatio="none" aria-hidden="true">
    <rect x="0" y="0" width="134" height="61" />
    <path d="M0 4.6H134M0 56.4H134M7.6 0V61M126.4 0V61M47.2 0V61M86.8 0V61M0 30.5H47.2M86.8 30.5H134" />
    <path className="cs-pc-net" d="M67 -3V64" />
  </svg>;
}

const fileName = (name: string) => `${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "player"}-card.png`;

export function PlayerCardView({ card, name, names, photo, period, onPhoto, onOpen }: {
  card: PlayerCard;
  name: string;
  names: Map<string, string>;
  photo: string | undefined;
  period: string;
  onPhoto: () => void;
  onOpen: () => void;
}) {
  const who = (id: string) => names.get(id) ?? "Archived player";
  const face = useRef<HTMLElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const winPct = Math.round(card.wins / Math.max(1, card.played) * 100);

  // Tilt and foil follow the pointer. Writes CSS variables directly, so moving never re-renders.
  function tilt(event: React.PointerEvent<HTMLDivElement>) {
    const el = face.current;
    if (!el || event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = el.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    el.style.setProperty("--mx", `${x * 100}%`);
    el.style.setProperty("--my", `${y * 100}%`);
    el.style.setProperty("--ry", `${(x - 0.5) * 14}deg`);
    el.style.setProperty("--rx", `${(0.5 - y) * 14}deg`);
    el.dataset.lit = "true";
  }
  function rest() {
    const el = face.current;
    if (!el) return;
    for (const key of ["--mx", "--my", "--rx", "--ry"]) el.style.removeProperty(key);
    delete el.dataset.lit;
  }

  async function download() {
    if (!face.current) return;
    setSaving(true);
    setError("");
    try {
      const { toPng } = await import("html-to-image");
      const url = await toPng(face.current, { pixelRatio: 3, style: { transform: "none" } });
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName(name);
      link.click();
    } catch {
      setError("Couldn't make the image. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return <div className="cs-pc-slot">
    <div className="cs-pc-tilt" onPointerMove={tilt} onPointerLeave={rest}>
      <article ref={face} className={`cs-pc t-${card.type.toLowerCase()}`} aria-label={`${name}'s card`}>
        <div className="cs-pc-holo" aria-hidden="true" />
        <div className="cs-pc-inner">
          <header className="cs-pc-top">
            <TypePip type={card.type} />
            <h3 className="cs-pc-name"><button type="button" onClick={onOpen}>{name}</button></h3>
            <p className="cs-pc-score"><small>score</small><strong>{Math.round(card.score)}</strong></p>
          </header>
          <div className="cs-pc-art">
            <CourtLines />
            {photo ? <img src={photo} alt="" /> : <span className="cs-pc-initials" aria-hidden="true">{initials(name)}</span>}
          </div>
          <div className="cs-pc-strip">
            <span className="cs-pc-title">{card.title.name}</span>
            <span className="cs-pc-record"><b>{card.wins}</b>–{card.losses}<small>{winPct}%</small></span>
          </div>
          <div className="cs-pc-bar" role="img" aria-label={`Won ${winPct}% of ${card.played} games`}><i style={{ width: `${winPct}%` }} /></div>
          <div className="cs-pc-moves">
            {card.moves.map((move) => <div key={move.name} className={`cs-pc-move t-${move.type.toLowerCase()}`}>
              <TypePip type={move.type} size="sm" />
              <div><p>{move.name}</p><small>{move.line}</small></div>
              <strong>{move.value}</strong>
            </div>)}
          </div>
          <dl className="cs-pc-foot">
            <div><dt>Weakness</dt><dd>{card.weakness ? <>{who(card.weakness.id)} <span>{card.weakness.wins}–{card.weakness.losses}</span></> : "None yet"}</dd></div>
            <div><dt>Best partner</dt><dd>{card.partner ? <>{who(card.partner.id)} <span>{card.partner.wins}–{card.partner.losses}</span></> : "Solo act"}</dd></div>
          </dl>
          <p className="cs-pc-flavor">{card.title.line}</p>
          <footer className="cs-pc-set">
            <span>gAmErS cOuRtSiDe</span>
            <span>{period}</span>
            <span>No. {card.rank}/{card.of}</span>
          </footer>
        </div>
        <div className="cs-pc-glare" aria-hidden="true" />
      </article>
    </div>
    <div className="cs-pc-actions">
      <button type="button" className="cs-text-button" onClick={onPhoto}><CameraIcon width={15} height={15} aria-hidden="true" />{photo ? `Change photo` : `Add photo`}<span className="cs-sr-only"> for {name}</span></button>
      <button type="button" className="cs-text-button" disabled={saving} onClick={download}><DownloadIcon width={15} height={15} aria-hidden="true" />{saving ? "Saving..." : "Download"}<span className="cs-sr-only"> {name}&apos;s card</span></button>
    </div>
    {error ? <p className="cs-help cs-danger" role="alert">{error}</p> : null}
  </div>;
}

export function LockedCardView({ card, name }: { card: LockedCard; name: string }) {
  const left = PROVISIONAL_GAMES - card.played;
  return <div className="cs-pc-slot">
    <article className="cs-pc is-locked" aria-label={`${name}'s card, locked`}>
      <div className="cs-pc-inner">
        <div className="cs-pc-art"><CourtLines /><LockClosedIcon className="cs-pc-lock" aria-hidden="true" /></div>
        <h3 className="cs-pc-name">{name}</h3>
        <div className="cs-pc-bar" aria-hidden="true"><i style={{ width: `${Math.round(card.played / PROVISIONAL_GAMES * 100)}%` }} /></div>
        <p className="cs-pc-locked-note">{card.played} of {PROVISIONAL_GAMES} games played. {left} more to unlock this card.</p>
      </div>
    </article>
  </div>;
}

/** Pick a photo, frame it with drag and zoom, and save it cropped to the card's picture window. */
export function PhotoCropper({ name, open, hasPhoto, onClose, onSave }: {
  name: string;
  open: boolean;
  hasPhoto: boolean;
  onClose: () => void;
  onSave: (url: string | null) => void;
}) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [error, setError] = useState("");
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const scale = image ? Math.max(OUT_W / image.naturalWidth, OUT_H / image.naturalHeight) * zoom : 1;
  const width = image ? image.naturalWidth * scale : 0;
  const height = image ? image.naturalHeight * scale : 0;
  const clamp = (x: number, y: number) => ({
    x: Math.max(-(width - OUT_W) / 2, Math.min((width - OUT_W) / 2, x)),
    y: Math.max(-(height - OUT_H) / 2, Math.min((height - OUT_H) / 2, y)),
  });
  const { x, y } = clamp(offset.x, offset.y);
  const left = OUT_W / 2 + x - width / 2;
  const top = OUT_H / 2 + y - height / 2;

  function pick(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setError("That file isn't an image."); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { setImage(img); setZoom(1); setOffset({ x: 0, y: 0 }); setError(""); };
    img.onerror = () => { URL.revokeObjectURL(url); setError("Couldn't read that image. Try a JPEG or PNG."); };
    img.src = url;
  }

  function save() {
    if (!image) return;
    const canvas = document.createElement("canvas");
    canvas.width = OUT_W;
    canvas.height = OUT_H;
    const context = canvas.getContext("2d");
    if (!context) { setError("This browser can't crop images."); return; }
    context.drawImage(image, left, top, width, height);
    onSave(canvas.toDataURL("image/webp", 0.85));
    onClose();
  }

  return <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
    <DialogContent className="cs-dialog">
      <DialogHeader>
        <DialogTitle>{hasPhoto ? "Change photo" : "Add a photo"}</DialogTitle>
        <DialogDescription>Drag to frame {name}, then zoom. Mockup: the photo stays in this browser.</DialogDescription>
      </DialogHeader>
      <input ref={input} type="file" accept="image/*" className="cs-sr-only" aria-label="Choose a photo" onChange={(event) => pick(event.target.files?.[0])} />
      {image ? <>
        <div
          ref={frame}
          className="cs-crop"
          onPointerDown={(event) => { drag.current = { x: event.clientX, y: event.clientY }; event.currentTarget.setPointerCapture(event.pointerId); }}
          onPointerMove={(event) => {
            if (!drag.current || !frame.current) return;
            const k = OUT_W / frame.current.getBoundingClientRect().width;
            const next = clamp(x + (event.clientX - drag.current.x) * k, y + (event.clientY - drag.current.y) * k);
            drag.current = { x: event.clientX, y: event.clientY };
            setOffset(next);
          }}
          onPointerUp={() => { drag.current = null; }}
        >
          <img src={image.src} alt="" draggable={false} style={{ left: `${left / OUT_W * 100}%`, top: `${top / OUT_H * 100}%`, width: `${width / OUT_W * 100}%` }} />
        </div>
        <label className="cs-crop-zoom">Zoom<input type="range" min={1} max={3} step={0.01} value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /></label>
      </> : <button type="button" className="cs-crop-empty" onClick={() => input.current?.click()}><CameraIcon width={22} height={22} aria-hidden="true" />Choose a photo</button>}
      {error ? <p className="cs-help cs-danger" role="alert">{error}</p> : null}
      <div className="cs-crop-actions">
        {hasPhoto ? <button type="button" className="cs-text-button" onClick={() => { onSave(null); onClose(); }}>Remove photo</button> : <span />}
        {image ? <button type="button" className="cs-text-button" onClick={() => input.current?.click()}>Pick another</button> : null}
        <button type="button" className="cs-button cs-button-primary" disabled={!image} onClick={save}>Use photo</button>
      </div>
    </DialogContent>
  </Dialog>;
}
