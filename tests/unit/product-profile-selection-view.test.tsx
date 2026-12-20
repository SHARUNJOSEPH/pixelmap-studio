import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ProductProfilePicker } from '../../src/features/product-library/ProductProfilePicker'

describe('ProductProfilePicker', () => {
  it('shows reviewed products and confidence/source status', () => {
    const html = renderToStaticMarkup(<ProductProfilePicker profiles={[]} onSelect={() => undefined} />)
    expect(html).toContain('Product profile')
    expect(html).toContain('Gloshine LM3.91')
    expect(html).toContain('Source evidence')
  })
})

