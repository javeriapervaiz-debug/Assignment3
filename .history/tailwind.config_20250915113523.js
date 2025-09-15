/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './src/**/*.{html,js,svelte,ts}',
    './src/app.html'
  ],
  theme: {
    extend: {
      // Add any custom theme extensions here if needed
    },
  },
  plugins: [
    // @tailwindcss/forms is already imported in app.css
  ],
}
