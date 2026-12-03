import { ImageResponse } from 'next/og'
import { LOGO_PATHS } from '@/data/logo'

export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

/** Home-screen icon: the factory mark on a dark tile. */
export default function AppleIcon() {
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#18181b' }}>
      <svg width="120" height="111" viewBox="0 0 475 440" fill="#fafafa" fillRule="evenodd">
        {LOGO_PATHS.slice(0, 3).map((d, i) => <path key={i} d={d} />)}
      </svg>
    </div>,
    size,
  )
}
