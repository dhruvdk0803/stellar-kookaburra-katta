import { createContext, useContext, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useBackToClose } from '@/hooks/useBackToClose';
import { cn } from '@/lib/utils';

export const PanelHeading = ({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
    <div>
      <h1 className="title text-3xl">{title}</h1>
      {note && <p className="mt-1 text-gray-600">{note}</p>}
    </div>
    {children && <div className="flex flex-wrap gap-2">{children}</div>}
  </div>
);

const TONES = {
  good: 'bg-[#dcefe2] text-[#14532d]',
  warn: 'bg-[#fff0bf] text-[#5c4300]',
  bad: 'bg-destructive/10 text-destructive',
  neutral: 'bg-gray-100 text-gray-700',
} as const;
export type Tone = keyof typeof TONES;

export const Badge = ({ tone, children }: { tone: Tone; children: ReactNode }) => (
  <span className={cn('inline-flex whitespace-nowrap rounded px-2 py-0.5 text-sm font-semibold', TONES[tone])}>{children}</span>
);

export const LoadState = ({ pending, error, retry, what }: { pending: boolean; error: boolean; retry: () => void; what: string }) => {
  if (pending) return <div className="space-y-2" aria-busy="true" aria-label={`Loading ${what}`}>{[0, 1, 2, 3, 4, 5].map((row) => <div key={row} className="shimmer h-14" />)}</div>;
  if (error) return <p className="rounded-md bg-destructive/10 px-4 py-3 text-destructive">The {what} didn’t load. <button type="button" onClick={retry} className="font-semibold underline">Try again</button></p>;
  return null;
};

export const Pager = ({ page, pages, onPage }: { page: number; pages: number; onPage: (page: number) => void }) => {
  // The buttons are under the list, and the next page starts at its top.
  const go = (next: number) => { onPage(next); window.scrollTo(0, 0); };
  return pages > 1 ? (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-end gap-2">
      <button type="button" aria-label="Previous page" disabled={page === 0} onClick={() => go(page - 1)} className="btn btn-line w-11 px-0"><ChevronLeft className="h-4 w-4" /></button>
      <span className="px-1">Page {page + 1} of {pages}</span>
      <button type="button" aria-label="Next page" disabled={page >= pages - 1} onClick={() => go(page + 1)} className="btn btn-line w-11 px-0"><ChevronRight className="h-4 w-4" /></button>
    </nav>
  ) : null;
};

/** Side editor used for products, categories and brands. */
export const Drawer = ({ open, onClose, title, description, wide, children }: { open: boolean; onClose: () => void; title: string; description: string; wide?: boolean; children: ReactNode }) => {
  useBackToClose(open, onClose);
  return (
  <Sheet open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
    <SheetContent
      side="right"
      // Losing a half-filled form to a stray click outside is worse than one extra press on Close.
      onInteractOutside={(event) => event.preventDefault()}
      className={cn('data-[state=closed]:duration-200 data-[state=open]:duration-300 ease-drawer flex w-full max-w-none flex-col gap-0 p-0 sm:max-w-none', wide ? 'sm:w-[min(56rem,94vw)]' : 'sm:w-[28rem]')}
    >
      <SheetHeader className="border-b border-gray-200 px-5 py-4 text-left sm:px-7">
        <SheetTitle className="title text-xl">{title}</SheetTitle>
        <SheetDescription className="sr-only">{description}</SheetDescription>
      </SheetHeader>
      {children}
    </SheetContent>
  </Sheet>
  );
};

export const FormField = ({ label, hint, htmlFor, children, className }: { label: ReactNode; hint?: ReactNode; htmlFor: string; children: ReactNode; className?: string }) => (
  <div className={cn('min-w-0', className)}>
    <label htmlFor={htmlFor} className="mb-1.5 block font-medium leading-snug">{label}</label>
    {children}
    {hint && <p className="mt-1.5 text-sm text-gray-600">{hint}</p>}
  </div>
);

interface ConfirmRequest { title: string; text: string; action: string }
const ConfirmContext = createContext<(request: ConfirmRequest) => Promise<boolean>>(async () => false);
/** `await confirm({...})` resolves to true only when the action button is pressed. */
export const useConfirm = () => useContext(ConfirmContext);

export const ConfirmProvider = ({ children }: { children: ReactNode }) => {
  const [open, setOpen] = useState<(ConfirmRequest & { resolve: (answer: boolean) => void }) | null>(null);
  const answer = (value: boolean) => { open?.resolve(value); setOpen(null); };
  return (
    <ConfirmContext.Provider value={(request) => new Promise((resolve) => setOpen({ ...request, resolve }))}>
      {children}
      <AlertDialog open={open !== null} onOpenChange={(next) => { if (!next) answer(false); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="title text-2xl">{open?.title}</AlertDialogTitle>
            <AlertDialogDescription className="text-base leading-relaxed text-gray-700">{open?.text}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:space-x-0">
            <AlertDialogCancel className="btn btn-line mt-0 h-11 text-base">Keep it</AlertDialogCancel>
            <button type="button" onClick={() => answer(true)} className="btn bg-destructive text-white hover:bg-destructive/90">{open?.action}</button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ConfirmContext.Provider>
  );
};
