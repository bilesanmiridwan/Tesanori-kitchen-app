import { bestTurn, cropped, escape, planDrawing, spaceDrawing, toSvg, wallDrawing, wallsToShow } from './drawing'
import type { Design } from './layout'
import { moodSvg } from './mood'
import { finishSchedule } from './schedule'

/** The client's document: the kitchen, its drawings, the moodboard and the schedule of what has been confirmed. */
export function packageHtml(design: Design, text: string, date = new Date()): string {
  const scene = { ...design, selected: null }
  const { rows, open } = finishSchedule(design)
  const cell = (v: string) => `<td>${escape(v)}</td>`
  const link = (url?: string) => (url && /^https:\/\//.test(url) ? `<br><a href="${escape(url)}">${escape(url)}</a>` : '')
  const table = rows.length
    ? `<table><thead><tr><th></th><th>Where</th><th>Use</th><th>Product</th><th>Maker</th><th>Code</th><th>Quantity</th><th>Source</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r.color && /^#[0-9a-f]{6}$/i.test(r.color) ? `<svg class="s" viewBox="0 0 10 10"><rect width="10" height="10" fill="${r.color}"/></svg>` : ''}</td>${cell(r.zone)}${cell(r.application)}<td><b>${escape(r.product)}</b>${r.note ? `<br>${escape(r.note)}` : ''}</td>${cell(r.maker)}${cell(r.code)}${cell(r.quantity)}<td>${escape(r.source)}${link(r.link)}</td></tr>`).join('')}</tbody></table>`
    : '<p>No material has been confirmed yet.</p>'
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escape(design.name)}</title><style>
@page{margin:14mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font:11px/1.5 Helvetica,Arial,sans-serif;color:#1c2a1d;margin:0}
h1,h2{font-family:Georgia,serif;font-weight:400;text-transform:uppercase;margin:0 0 10px}h1{font-size:34px;line-height:1}h2{font-size:22px}
section{break-before:page}.v svg{width:100%;max-height:620px}.w{display:flex;flex-wrap:wrap;gap:12px}.w svg{width:calc(50% - 6px);max-height:300px;break-inside:avoid}.m svg{display:block;margin:0 auto;height:230mm;max-width:100%}
table{width:100%;border-collapse:collapse;font-size:9.5px;line-height:1.4}th{text-align:left;font-weight:600;border-bottom:1.5px solid #1c2a1d;padding:4px 6px}td{vertical-align:top;border-bottom:1px solid #c9cfc4;padding:6px;overflow-wrap:break-word}td a{word-break:break-all}tr{break-inside:avoid}.s{width:26px;height:26px;border:1px solid #c9cfc4}
p{margin:0 0 10px}pre{white-space:pre-wrap;font:inherit;margin:0}</style></head><body>
<h1>${escape(design.name)}</h1><p>TESANORI Kitchen, ${escape(date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }))}</p>
<div class="v">${toSvg(cropped(spaceDrawing(scene, bestTurn(scene), 30, { rich: true }).shapes))}</div>
<section><h2>Drawings</h2><div class="w">${toSvg(planDrawing(scene))}${wallsToShow(scene).map((w) => toSvg(wallDrawing(scene, w))).join('')}</div></section>
<section class="m"><h2>Moodboard</h2>${moodSvg(design)}</section>
<section><h2>Finish schedule</h2><p>Only materials that have been confirmed are listed. Quantities come from the drawing and leave out cutting waste.</p>${table}${open.length ? `<p style="margin-top:12px"><b>Still to confirm:</b> ${escape(open.join(', '))}.</p>` : ''}</section>
<section><h2>Notes</h2><pre>${escape(text)}</pre></section></body></html>`
}
