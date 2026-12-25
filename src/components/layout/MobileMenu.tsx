import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Phone } from 'lucide-react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import WhatsAppIcon from '@/components/WhatsAppIcon';
import { useCategoryTree } from '@/hooks/useCatalog';
import { categoryShopUrl } from '@/lib/catalog';
import { categoryDisplayName } from '@/lib/homeCatalog';
import { PHONE_DISPLAY, PHONE_LINK, whatsappLink } from '@/lib/site';

const PAGES = [
  { label: 'Wishlist', path: '/wishlist' },
  { label: 'Projects', path: '/projects' },
  { label: 'Blog', path: '/blog' },
  { label: 'About', path: '/about' },
  { label: 'Contact', path: '/contact' },
];

const MobileMenu = () => {
  const { data: tree = [], isPending, isError } = useCategoryTree();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [location.pathname, location.search]);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger aria-label="Open menu" className="-ml-2.5 flex h-11 w-11 items-center justify-center lg:hidden">
        <Menu className="h-6 w-6" />
      </SheetTrigger>
      <SheetContent side="left" className="data-[state=closed]:duration-200 data-[state=open]:duration-300 ease-drawer flex w-[min(22rem,88vw)] max-w-none flex-col gap-0 p-0">
        <SheetHeader className="border-b border-gray-200 px-5 py-4 text-left">
          <SheetTitle className="title text-xl">Shop by category</SheetTitle>
          <SheetDescription className="sr-only">Product categories and other pages</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-6">
          {isPending && <p className="py-4 text-gray-600">Loading categories…</p>}
          {isError && <p className="py-4 text-gray-600">Categories could not be loaded. <Link to="/shop" className="link">See all products</Link></p>}
          <Accordion type="single" collapsible>
            {tree.map((root) => {
              const name = categoryDisplayName(root.slug, root.name);
              return root.children.length ? (
                <AccordionItem key={root.id} value={root.id} className="border-gray-200">
                  <AccordionTrigger className="py-3.5 text-left text-[1.0625rem] font-semibold hover:no-underline">{name}</AccordionTrigger>
                  <AccordionContent className="pb-3 text-base">
                    <Link to={categoryShopUrl(root.slug)} className="block py-2 font-medium">All {name}</Link>
                    {root.children.map((child) => (
                      <Link key={child.id} to={categoryShopUrl(child.slug)} className="block py-2 text-gray-600">{child.name}</Link>
                    ))}
                  </AccordionContent>
                </AccordionItem>
              ) : (
                <Link key={root.id} to={categoryShopUrl(root.slug)} className="block border-b border-gray-200 py-3.5 text-[1.0625rem] font-semibold leading-snug">{name}</Link>
              );
            })}
          </Accordion>
          <ul className="mt-6 space-y-1">
            {PAGES.map((page) => (
              <li key={page.path}><Link to={page.path} className="block py-2 text-gray-700">{page.label}</Link></li>
            ))}
          </ul>
        </div>
        <div className="grid grid-cols-2 gap-2 border-t border-gray-200 p-4">
          <a href={PHONE_LINK} aria-label={`Call ${PHONE_DISPLAY}`} className="btn btn-line px-3"><Phone className="h-4 w-4" />Call</a>
          <a href={whatsappLink()} target="_blank" rel="noopener noreferrer" className="btn btn-line px-3"><WhatsAppIcon className="h-4 w-4" />WhatsApp</a>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default MobileMenu;
