import { Link } from 'react-router-dom';

const SectionHeading = ({ id, title, to, linkLabel }: { id: string; title: string; to?: string; linkLabel?: string }) => (
  <div className="mb-6 flex items-end justify-between gap-6 sm:mb-8">
    <h2 id={id} className="title text-[1.75rem] sm:text-4xl">{title}</h2>
    {to && linkLabel && <Link to={to} className="link shrink-0 pb-0.5 sm:text-lg">{linkLabel}</Link>}
  </div>
);

export default SectionHeading;
