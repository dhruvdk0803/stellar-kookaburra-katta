import { Link } from 'react-router-dom';
import { useCategoryTree } from '@/hooks/useCatalog';
import { categoryShopUrl } from '@/lib/catalog';
import { categoryDisplayName } from '@/lib/homeCatalog';
import { PHONE_DISPLAY, PHONE_LINK, whatsappLink } from '@/lib/site';
import Logo from './Logo';

const COLUMNS = [
  {
    title: 'Help',
    links: [
      { label: 'Shipping', path: '/shipping' },
      { label: 'Returns and refunds', path: '/returns' },
      { label: 'Track an order', path: '/account' },
      { label: 'Contact', path: '/contact' },
    ],
  },
  {
    title: 'Katta',
    links: [
      { label: 'About', path: '/about' },
      { label: 'Projects', path: '/projects' },
      { label: 'Blog', path: '/blog' },
      { label: 'Privacy policy', path: '/privacy-policy' },
      { label: 'Terms of service', path: '/terms-of-service' },
    ],
  },
];

const linkClass = 'inline-block py-1 text-gray-300 underline-offset-4 hover:text-white hover:underline';

const Footer = () => {
  const { data: tree = [] } = useCategoryTree();
  return (
    <footer className="bg-gray-900 pb-[var(--tabbar)] text-white lg:pb-0">
      <div className="wrap grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr] lg:py-16">
        <div>
          <Logo inverted />
          <p className="mt-5 max-w-xs text-gray-300">Interior and construction materials for homes, shops and sites. Based in Jaipur, Rajasthan.</p>
          <p className="mt-5 flex flex-col items-start">
            <a href={PHONE_LINK} className={linkClass}>{PHONE_DISPLAY}</a>
            <a href={whatsappLink()} target="_blank" rel="noopener noreferrer" className={linkClass}>Chat on WhatsApp</a>
          </p>
        </div>
        <nav aria-label="Shop">
          <h2 className="text-lg font-semibold">Shop</h2>
          <ul className="mt-3">
            {tree.slice(0, 6).map((root) => (
              <li key={root.id}><Link to={categoryShopUrl(root.slug)} className={linkClass}>{categoryDisplayName(root.slug, root.name)}</Link></li>
            ))}
            <li><Link to="/shop" className={linkClass}>All products</Link></li>
          </ul>
        </nav>
        {COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <h2 className="text-lg font-semibold">{column.title}</h2>
            <ul className="mt-3">
              {column.links.map((link) => <li key={link.label}><Link to={link.path} className={linkClass}>{link.label}</Link></li>)}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-gray-700">
        <p className="wrap py-5 text-sm text-gray-400">© {new Date().getFullYear()} Katta Interiors. Prices include GST.</p>
      </div>
    </footer>
  );
};

export default Footer;
