/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          orange: '#FE6601',
          'orange-hover': '#E55A00',
          'orange-text': '#C84B00',
          'orange-soft': '#FFF2E8',
        },
        ink: {
          DEFAULT: '#0C0C0E',
          secondary: '#29292D',
          body: '#171719',
          muted: '#66666B',
        },
        surface: {
          DEFAULT: '#FFFFFF',
          subtle: '#F4F4F4',
          alt: '#EDEDED',
          border: '#DDDDDF',
        },
      },
      fontFamily: {
        display: ['"Barlow Condensed"', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
