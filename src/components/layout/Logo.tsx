/** The K-and-roof mark redrawn from the logo as vector, with the shop name beside it. */
const Logo = ({ inverted = false }: { inverted?: boolean }) => (
  <span className={`inline-flex items-center gap-2.5 ${inverted ? 'text-white' : 'text-gray-900'}`}>
    <svg viewBox="0 0 236 228" className="h-9 w-auto sm:h-10" fill="currentColor" aria-hidden="true">
      <path d="M0 0h43v134L184 27h15L128 78l107 106v41L104 96 43 144v73H0z" />
      <path d="M91 156h16v16H91zm22 0h17v16h-17zM91 179h16v16H91zm22 0h17v16h-17z" />
    </svg>
    <span className="leading-none">
      {/* The name as a drawing: its extra wide letters are used nowhere else, so no font is needed for them. */}
      <svg viewBox="0 0 7551 1278" className="h-[0.8625rem] w-auto" fill="currentColor" role="img" aria-label="Katta">
        <path d="M1043 1278 544 722H500V526H544L1043 0H1523L893 655V573L1538 1278ZM130 1278V0H531V1278ZM1493 1278 2012 0H2593L3105 1278H2692L2317 248H2289L1907 1278ZM1920 1004V701H2678V1004ZM3604 1278V133H4005V1278ZM3130 315V0H4479V315ZM5027 1278V133H5428V1278ZM4553 315V0H5902V315ZM5926 1278 6445 0H7026L7538 1278H7125L6750 248H6722L6340 1278ZM6353 1004V701H7111V1004Z" />
      </svg>
      <span className={`mt-1.5 block text-[0.8125rem] font-medium leading-none ${inverted ? 'text-gray-300' : 'text-gray-600'}`}>Interior</span>
    </span>
  </span>
);

export default Logo;
