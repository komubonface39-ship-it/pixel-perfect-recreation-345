# Worshipper Edu design library

## Theme and font setup

Import the attached library's entry or its `styles.css` to load the theme. The theme declares Manrope for body text and Fraunces for display headings. The library does not copy the preview application's document head, so consumers must register these font links in their own root document head:

```tsx
links: [
  { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
  { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
  {
    rel: 'stylesheet',
    href: 'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,700&family=Manrope:wght@400;500;600;700&display=swap',
  },
]
```

For TanStack Start, add these links to the existing root route's `head()` result without replacing its other links or metadata. For other React hosts, register equivalent HTML link elements once in the document head. Do not put a remote CSS `@import` in the theme stylesheet: the stylesheet compiler resolves imports from the filesystem. Do not assume importing the library barrel loads external fonts automatically. If the consumer's security policy blocks external fonts, obtain and bundle licensed font files under the attached library's assets and use relative `@font-face` URLs instead.

Use the theme's semantic tokens and existing controls rather than introducing parallel styling or replacement fonts. Preserve accessible labels, visible keyboard focus and the separation between platform identity and school identity. Reference the generated design-token and component guidance for the library's public API.