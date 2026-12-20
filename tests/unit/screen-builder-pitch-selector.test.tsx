import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ProductProfilePicker } from '../../src/features/product-library/ProductProfilePicker'

describe('ProductProfilePicker', () => {
  it('renders a compact pitch selector instead of a long profile card list', () => {
    const html = renderToStaticMarkup(<ProductProfilePicker onSelect={vi.fn()} onPitchChange={vi.fn()} />)

    expect(html).toContain('Pixel pitch')
    expect(html).toContain('P3.9')
    expect(html).toContain('P2.6')
    expect(html).toContain('Custom')
    expect(html).not.toContain('Source evidence:')
    expect(html).not.toContain('class="profile-list"')
    expect(html).not.toContain('Show reviewed cabinet profile details')
  })
})
