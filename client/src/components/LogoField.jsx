import { useEffect, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { Field } from './ui.jsx';

const imageTypes = ['image/png', 'image/jpeg', 'image/webp'];

export function LogoField({ label = 'Organization logo', logo, currentUrl, onChange, disabled, unavailable, error }) {
  const [preview, setPreview] = useState(null);
  const [fileError, setFileError] = useState('');

  useEffect(() => {
    if (!logo) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(logo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logo]);

  function select(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (!imageTypes.includes(file.type) || file.size > 2 * 1024 * 1024) {
      setFileError('Choose a PNG, JPEG or WebP image up to 2 MB.');
      return;
    }
    setFileError('');
    onChange(file);
  }

  const image = preview || currentUrl;
  return (
    <div className="logo-field">
      <span className="logo-preview">{image ? <img src={image} alt={label + " preview"} /> : <ImagePlus size={22} />}</span>
      <div className="min-w-0 flex-1">
        <Field label={label} type="file" accept={imageTypes.join(',')} onChange={select}
          disabled={disabled || unavailable} error={fileError || error}
          hint={unavailable ? 'Image uploads are unavailable on this server.' : 'Optional. PNG, JPEG or WebP up to 2 MB.'} />
        {logo && <p className="field-hint break-all">Selected file: {logo.name}</p>}
        {logo && <button type="button" className="text-action mt-2 inline-flex items-center gap-1" disabled={disabled} onClick={() => { setFileError(''); onChange(null); }}><X size={14} /> Clear selected file</button>}
      </div>
    </div>
  );
}
