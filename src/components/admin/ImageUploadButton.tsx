import { useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { uploadImage } from '@/api/admin';
import { getErrorMessage } from '@/lib/errors';

interface ImageUploadButtonProps {
  folder: 'products' | 'categories' | 'brands';
  onUploaded: (urls: string[]) => void;
  onBusyChange?: (busy: boolean) => void;
  multiple?: boolean;
  /** How many more files are allowed. */
  limit?: number;
  label: string;
}

const ImageUploadButton = ({ folder, onUploaded, onBusyChange, multiple, limit = 1, label }: ImageUploadButtonProps) => {
  const [busy, setBusy] = useState(false);
  const change = (value: boolean) => { setBusy(value); onBusyChange?.(value); };

  const upload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    if (files.length > limit) { toast.error(`You can add ${limit} more ${limit === 1 ? 'image' : 'images'}.`); return; }
    change(true);
    const urls: string[] = [];
    for (const file of files) {
      try {
        urls.push(await uploadImage(file, folder));
      } catch (error) {
        toast.error(`${file.name} was not uploaded: ${getErrorMessage(error)}`);
      }
    }
    change(false);
    if (urls.length) onUploaded(urls);
  };

  return (
    <label className={`btn btn-line cursor-pointer px-4 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
      {busy ? 'Uploading…' : label}
      <input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" multiple={multiple} disabled={busy} onChange={upload} className="sr-only" />
    </label>
  );
};

export default ImageUploadButton;
