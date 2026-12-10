/** Download helpers for the "Export" controls. */

const SVG_CSS = `
  .water { fill: #eef1f3; }
  .place-labels text { fill: #cdd3d8; font-size: 15px; font-weight: 600;
    letter-spacing: 3px; text-anchor: middle; }
  .station-dot { fill: #fff; stroke: #2b3640; stroke-width: 2; }
  .station-outline { fill: none; stroke: #2b3640; stroke-width: 2; }
  .transfer-ring { fill: none; stroke: #2b3640; stroke-width: 1.5; }
  .pin-ring { fill: none; stroke-width: 2.5; }
  .station-label { fill: #3b4650; font-size: 13px; paint-order: stroke;
    stroke: #fff; stroke-width: 3px; stroke-linejoin: round; }
  text { font-family: -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; }
`;

export function downloadDataUrl(url: string, filename: string): void {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
}

export function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  downloadDataUrl(url, filename);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function toCsv(rows: (string | number | null)[][]): string {
  return rows
    .map((row) => row.map((cell) => {
      if (cell === null) return "";
      const text = String(cell);
      return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    }).join(","))
    .join("\r\n");
}

/** Rasterise the inline schematic SVG, inlining the handful of styles it uses. */
export async function svgToPng(svg: SVGSVGElement, filename: string): Promise<void> {
  const width = svg.viewBox.baseVal.width || svg.clientWidth;
  const height = svg.viewBox.baseVal.height || svg.clientHeight;
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));

  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = SVG_CSS;
  const background = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  background.setAttribute("width", String(width));
  background.setAttribute("height", String(height));
  background.setAttribute("fill", "#ffffff");
  clone.insertBefore(style, clone.firstChild);
  clone.insertBefore(background, style.nextSibling);

  const source = new XMLSerializer().serializeToString(clone);
  const objectUrl = URL.createObjectURL(new Blob([source], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Could not rasterise the map"));
      image.src = objectUrl;
    });

    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable");
    context.scale(scale, scale);
    context.drawImage(image, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (blob) download(blob, filename);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
