// Rebuild with: pnpm dlx tailwindcss@3.4.17 -c tailwind.config.cjs -i tailwind.input.css -o index-tailwind.css --minify
module.exports = {
  content: ['./*.html', './shared-jump-top.js'],
  theme: {
    extend: {
      fontFamily: { poppins: ['Poppins', 'sans-serif'] },
      colors: {
        brand: {
          dark: '#0a0a0f',
          card: 'rgba(25, 25, 35, 0.65)',
          primary: '#00f3ff',
          secondary: '#ff00ea',
          tertiary: '#b026ff'
        }
      }
    }
  },
  safelist: [
    { pattern: /^(border|bg|text)-(purple|cyan|yellow)-(300|500)(\/(15|30))?$/ }
  ],
  plugins: []
};
