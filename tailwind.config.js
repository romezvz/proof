// Theme copied verbatim from the Stitch export (03_TECHNICAL/stitch_proof, identical in every screen).
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{html,ts}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        bone: '#E8E5DC',
        'off-white': '#F0EFE9',
        ash: '#D4D4D4',
        silver: '#BEBFBD',
        'light-surface': '#FFFFFF',
        'light-surface-secondary': '#F5F5F5',
        'light-divider': '#E5E5E5',
        'light-on-surface': '#171717',
        'light-text-secondary': '#737373',
        'light-primary': '#171717',
        'light-on-primary': '#FFFFFF',
        'light-error': '#BA1A1A',
        'light-on-error': '#FFFFFF',
        'light-success': '#15803D',
        'light-on-success': '#FFFFFF',
        'dark-surface': '#121212',
        'dark-surface-secondary': '#1C1C1C',
        'dark-divider': '#353535',
        'dark-on-surface': '#F5F5F5',
        'dark-text-secondary': '#A3A3A3',
        'dark-primary': '#E8E5DC',
        'dark-on-primary': '#171717',
        'dark-error': '#FF897D',
        'dark-on-error': '#410002',
        'dark-success': '#4ADE80',
        'dark-on-success': '#052E16',
      },
      borderRadius: {
        sm: '6px',
        DEFAULT: '8px',
        md: '10px',
        lg: '12px',
        full: '9999px',
      },
      spacing: {
        xs: '4px',
        sm: '8px',
        md: '12px',
        lg: '16px',
        xl: '24px',
        '2xl': '32px',
        '3xl': '48px',
      },
      fontFamily: {
        extended: ['"Anybody Wide"', '"Inter"', 'sans-serif'],
        headline: ['"Inter"', 'sans-serif'],
        title: ['"Inter"', 'sans-serif'],
        body: ['"Inter"', 'sans-serif'],
        label: ['"Inter"', 'sans-serif'],
        caption: ['"Inter"', 'sans-serif'],
      },
      fontSize: {
        'extended-lg': ['44px', { lineHeight: '46px', letterSpacing: '-1px', fontWeight: '800' }],
        'extended-lg-mobile': [
          '32px',
          { lineHeight: '34px', letterSpacing: '-0.5px', fontWeight: '800' },
        ],
        'condensed-lg': [
          '40px',
          { lineHeight: '42px', letterSpacing: '-0.5px', fontWeight: '700' },
        ],
        'condensed-lg-mobile': [
          '32px',
          { lineHeight: '34px', letterSpacing: '-0.25px', fontWeight: '700' },
        ],
        'headline-md': ['18px', { lineHeight: '24px', letterSpacing: '-0.2px', fontWeight: '600' }],
        'title-sm': ['14px', { lineHeight: '20px', letterSpacing: '-0.1px', fontWeight: '600' }],
        'body-md': ['14px', { lineHeight: '20px', letterSpacing: '0px', fontWeight: '400' }],
        'label-md': ['13px', { lineHeight: '18px', letterSpacing: '0px', fontWeight: '500' }],
        'label-sm': ['12px', { lineHeight: '16px', letterSpacing: '0.2px', fontWeight: '500' }],
        'caption-xs': ['12px', { lineHeight: '16px', letterSpacing: '0.4px', fontWeight: '500' }],
      },
      transitionDuration: {
        'state-change': '120ms',
      },
      transitionDelay: {
        'state-change': '0ms',
      },
      transitionTimingFunction: {
        'state-change': 'ease-out',
      },
    },
  },
  plugins: [
    require('@tailwindcss/forms'),
    require('@tailwindcss/container-queries'),
    // Compact controls only where there is a mouse: on touch screens they keep their 44 px.
    ({ addVariant }) => addVariant('mouse', '@media (min-width: 768px) and (pointer: fine)'),
    // Artwork beside the controls: desktop, and phones held sideways.
    ({ addVariant }) =>
      addVariant('split', [
        '@media (min-width: 1024px), (min-width: 560px) and (max-height: 500px)',
      ]),
    // Where the footer shows (not on low desktop windows nor on phones held sideways), and the low
    // phones where it takes less room.
    ({ addVariant }) =>
      addVariant('foot', [
        '@media (min-height: 701px), (max-width: 1023px) and (min-height: 501px)',
      ]),
    ({ addVariant }) =>
      addVariant(
        'low',
        '@media (max-width: 1023px) and (min-height: 501px) and (max-height: 700px)',
      ),
  ],
};
