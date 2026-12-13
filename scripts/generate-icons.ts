/// <reference types="node" />
/**
 * Renders public/icons/icon.svg to the PNG sizes browsers need.
 * Run after editing the SVG: pnpm icons
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Resvg } from '@resvg/resvg-js'

const ICON_DIR = join(import.meta.dirname, '../public/icons')
const SIZES = [16, 32, 48, 128] as const

const svg = readFileSync(join(ICON_DIR, 'icon.svg'))
for (const size of SIZES) {
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: size } })
    .render()
    .asPng()
  writeFileSync(join(ICON_DIR, `icon-${size}.png`), png)
  console.log(`icon-${size}.png`)
}
