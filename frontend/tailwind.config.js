/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: { extend: {
    colors: { ink: '#dce8f8', muted: '#94a7c0', brand: { DEFAULT: '#6da7ff', dark: '#3978d7', soft: '#172d4a' }, mint: '#123b39', canvas: '#081322' },
    boxShadow: { soft: '0 14px 42px rgba(0, 0, 0, .22)' },
    borderRadius: { '2xl': '1.25rem' }
  } },
  plugins: []
}
