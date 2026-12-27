/** Jours écoulés depuis une date AAAA-MM-JJ (0 minimum). */
export function daysSince(dateStr: string, now: Date = new Date()): number | null {
  const t = Date.parse(dateStr);
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((now.getTime() - t) / 86400000));
}

export function missingSinceLabel(dateStr: string, now: Date = new Date()): string {
  const d = daysSince(dateStr, now);
  if (d === null) return '';
  if (d === 0) return "Disparu(e) depuis aujourd'hui";
  if (d === 1) return 'Disparu(e) depuis 1 jour';
  return `Disparu(e) depuis ${d} jours`;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; } else { line = test; }
  }
  if (line) lines.push(line);
  return lines;
}

export interface PosterData {
  name: string; age: string; city: string; district: string;
  lastSeenDate: string; description: string; photo?: ImageBitmap | HTMLImageElement | null;
}

/** Dessine l'affiche (1080×1350) : aucune donnée privée, aucun numéro de plainte, aucun GPS. */
export function drawMissingPoster(canvas: HTMLCanvasElement, d: PosterData): void {
  const W = 1080, H = 1350;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#B91C1C'; ctx.fillRect(0, 0, W, 150);
  ctx.fillStyle = '#FFFFFF'; ctx.font = '900 76px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('AVIS DE RECHERCHE', W / 2, 100);
  let y = 190;
  if (d.photo) {
    const pw = 560, ph = 560;
    const iw = (d.photo as any).width, ih = (d.photo as any).height;
    const scale = Math.max(pw / iw, ph / ih);
    ctx.save();
    ctx.beginPath(); ctx.rect((W - pw) / 2, y, pw, ph); ctx.clip();
    ctx.drawImage(d.photo as any, (W - iw * scale) / 2, y + (ph - ih * scale) / 2, iw * scale, ih * scale);
    ctx.restore();
    ctx.strokeStyle = '#B91C1C'; ctx.lineWidth = 8; ctx.strokeRect((W - pw) / 2, y, pw, ph);
    y += ph + 60;
  } else {
    const pw = 560, ph = 560, px = (W - pw) / 2;
    ctx.fillStyle = '#EAE5D9'; ctx.fillRect(px, y, pw, ph);
    ctx.fillStyle = '#777875';
    ctx.beginPath(); ctx.arc(W / 2, y + 190, 92, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(px + 55, y + ph);
    ctx.bezierCurveTo(px + 75, y + 365, px + 165, y + 300, W / 2, y + 300);
    ctx.bezierCurveTo(px + 395, y + 300, px + 485, y + 365, px + 505, y + ph);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#D4AF37'; ctx.lineWidth = 8; ctx.strokeRect(px, y, pw, ph);
    y += ph + 60;
  }
  ctx.fillStyle = '#111111'; ctx.font = '900 64px sans-serif';
  ctx.fillText(`${d.name}${d.age ? ' — ' + d.age : ''}`.slice(0, 40), W / 2, y); y += 56;
  ctx.fillStyle = '#B91C1C'; ctx.font = 'bold 38px sans-serif';
  ctx.fillText(missingSinceLabel(d.lastSeenDate) || `Vu(e) le ${d.lastSeenDate}`, W / 2, y); y += 50;
  ctx.fillStyle = '#333333'; ctx.font = '34px sans-serif';
  ctx.fillText(`${d.city}${d.district ? ' — ' + d.district : ''}`.slice(0, 60), W / 2, y); y += 56;
  ctx.font = '30px sans-serif';
  for (const l of wrapText(ctx, d.description, W - 160).slice(0, 4)) { ctx.fillText(l, W / 2, y); y += 40; }
  ctx.fillStyle = '#111111'; ctx.fillRect(0, H - 120, W, 120);
  ctx.fillStyle = '#D4AF37'; ctx.font = '900 34px sans-serif';
  ctx.fillText('Une information ? Ouvre AfriSOS › Personnes disparues', W / 2, H - 66);
  ctx.fillStyle = '#FFFFFF'; ctx.font = '26px sans-serif';
  ctx.fillText('afrisos.online', W / 2, H - 28);
}
