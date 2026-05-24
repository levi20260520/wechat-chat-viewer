import type { Config } from 'tailwindcss'

export default {
  content: ['./src/renderer/**/*.{ts,tsx,html}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        wechat: {
          green: '#07C160',
          'green-dark': '#06AD56',
          bg: '#F5F5F5',
          'bg-dark': '#1A1A1A',
          bubble: {
            self: '#95EC69',
            other: '#FFFFFF',
            'self-dark': '#3E6B36',
            'other-dark': '#2C2C2C'
          }
        }
      }
    }
  },
  plugins: []
} satisfies Config
