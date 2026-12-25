import { NavLink } from 'react-router-dom';
import { Heart, Home, LayoutGrid, ShoppingCart, User } from 'lucide-react';
import { useCart } from '@/contexts/CartContext';
import { cn } from '@/lib/utils';

const TABS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/shop', label: 'Shop', icon: LayoutGrid },
  { to: '/wishlist', label: 'Wishlist', icon: Heart },
  { to: '/cart', label: 'Cart', icon: ShoppingCart },
  { to: '/account', label: 'Account', icon: User },
];

/** Phone navigation within thumb reach. */
const TabBar = () => {
  const { cartCount } = useCart();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="grid h-[3.75rem] grid-cols-5">
        {TABS.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) => cn(
                'relative flex h-full flex-col items-center justify-center gap-1 text-[0.8125rem] font-medium leading-none text-gray-600',
                isActive && 'font-semibold text-gray-900 before:absolute before:inset-x-4 before:top-0 before:h-[3px] before:bg-signal',
              )}
            >
              <span className="relative">
                <Icon aria-hidden="true" className="h-[1.375rem] w-[1.375rem]" />
                {to === '/cart' && cartCount > 0 && (
                  <span className="absolute -right-2.5 -top-1.5 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-signal px-1 text-[0.6875rem] font-bold leading-none text-gray-900">
                    {cartCount > 99 ? '99+' : cartCount}
                  </span>
                )}
              </span>
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
};

export default TabBar;
