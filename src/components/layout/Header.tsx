import { Link } from 'react-router-dom';
import { Heart, ShoppingCart, User } from 'lucide-react';
import WhatsAppIcon from '@/components/WhatsAppIcon';
import { useAuth } from '@/contexts/AuthContext';
import { useCart } from '@/contexts/CartContext';
import { useWishlist } from '@/contexts/WishlistContext';
import { PHONE_DISPLAY, PHONE_LINK, whatsappLink } from '@/lib/site';
import CategoryMenu from './CategoryMenu';
import Logo from './Logo';
import MobileMenu from './MobileMenu';
import SearchBox from './SearchBox';

const CountBadge = ({ count }: { count: number }) =>
  count > 0 ? (
    <span className="absolute -right-2 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-signal px-1 text-xs font-bold leading-none text-gray-900">
      {count > 99 ? '99+' : count}
    </span>
  ) : null;

const action = 'flex h-12 min-w-[4.25rem] flex-col items-center justify-center gap-0.5 rounded-md px-2 text-sm font-medium leading-none text-gray-700 transition-colors duration-150 hover:bg-gray-100 hover:text-gray-900';

const Header = () => {
  const { user } = useAuth();
  const { cartCount } = useCart();
  const { wishlist } = useWishlist();
  const firstName = user?.name?.trim().split(/\s+/)[0];

  return (
    <>
      <div className="hidden bg-gray-900 text-sm text-gray-200 lg:block">
        <div className="wrap flex h-9 items-center justify-between">
          <p>Free shipping on every order. No minimum.</p>
          <p className="flex items-center gap-5">
            <a href={PHONE_LINK} className="hover:text-white">{PHONE_DISPLAY}</a>
            <a href={whatsappLink()} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:text-white">
              <WhatsAppIcon className="h-4 w-4" />Ask on WhatsApp
            </a>
          </p>
        </div>
      </div>

      <header className="sticky top-0 z-40 border-b border-gray-200 bg-white">
        <div className="wrap flex h-16 items-center gap-2 lg:h-[4.75rem] lg:gap-8">
          <MobileMenu />
          <Link to="/" aria-label="Katta Interior, home" className="shrink-0"><Logo /></Link>
          <SearchBox className="hidden max-w-3xl flex-1 lg:block" />
          <div className="ml-auto flex items-center lg:gap-1">
            <Link to="/account" className={`${action} max-sm:hidden`}>
              <User aria-hidden="true" className="h-5 w-5" />
              <span className="max-w-[5.5rem] truncate py-px">{user ? firstName || 'Account' : 'Sign in'}</span>
            </Link>
            <Link to="/wishlist" className={`${action} max-lg:hidden`}>
              <span className="relative"><Heart aria-hidden="true" className="h-5 w-5" /><CountBadge count={wishlist.length} /></span>
              <span className="py-px">Wishlist</span>
            </Link>
            <Link to="/cart" aria-label={`Cart, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}`} className={action}>
              <span className="relative"><ShoppingCart aria-hidden="true" className="h-5 w-5" /><CountBadge count={cartCount} /></span>
              <span className="py-px">Cart</span>
            </Link>
          </div>
        </div>
        <div className="wrap pb-3 lg:hidden"><SearchBox /></div>
        <div className="hidden lg:block"><CategoryMenu /></div>
      </header>
    </>
  );
};

export default Header;
