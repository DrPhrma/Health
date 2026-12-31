/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: { extend: {
    colors: { ink: '#15233b', muted: '#718096', brand: { DEFAULT: '#2768d9', dark: '#1749a5', soft: '#eaf2ff' }, mint: '#e8f6f2', canvas: '#f5f8fc' },
    boxShadow: { soft: '0 14px 42px rgba(24, 48, 83, .07)' },
    borderRadius: { '2xl': '1.25rem' }
  } },
  plugins: []
}
