/** The K-and-roof mark redrawn from the logo as vector, with the shop name beside it. */
const Logo = ({ inverted = false }: { inverted?: boolean }) => (
  <span className={`inline-flex items-center gap-2.5 ${inverted ? 'text-white' : 'text-gray-900'}`}>
    <svg viewBox="0 0 236 228" className="h-9 w-auto sm:h-10" fill="currentColor" aria-hidden="true">
      <path d="M0 0h43v134L184 27h15L128 78l107 106v41L104 96 43 144v73H0z" />
      <path d="M91 156h16v16H91zm22 0h17v16h-17zM91 179h16v16H91zm22 0h17v16h-17z" />
    </svg>
    <span className="leading-none">
      <span className="block text-[1.35rem] font-extrabold leading-none tracking-tight [font-stretch:122%]">KATTA</span>
      <span className={`mt-0.5 block text-[0.8125rem] font-medium leading-none ${inverted ? 'text-gray-300' : 'text-gray-600'}`}>Interior</span>
    </span>
  </span>
);

export default Logo;
