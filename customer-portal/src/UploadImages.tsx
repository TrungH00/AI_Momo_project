import { useId, useState } from 'react';
import { FileImage, UploadCloud, X } from 'lucide-react';
import { imageTypes, validateFiles } from './customerApi';

export function UploadImages({ files, onChange, disabled = false }: {
  files: File[]; onChange: (files: File[]) => void; disabled?: boolean;
}) {
  const inputId = useId();
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);

  function addFiles(incoming: File[]) {
    const next = [...files];
    for (const file of incoming) {
      if (!next.some((item) => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified)) {
        next.push(file);
      }
    }
    const validation = validateFiles(next);
    setError(validation);
    if (!validation) onChange(next);
  }

  return (
    <>
      <label htmlFor={inputId} className="upload-zone" data-dragging={dragging} data-disabled={disabled}
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (!disabled) addFiles(Array.from(event.dataTransfer.files));
        }}>
        <UploadCloud size={25} aria-hidden="true" />
        <span><strong>Chọn ảnh</strong> hoặc kéo thả vào đây</span>
        <small>JPEG, PNG hoặc WebP · Tối đa 5 ảnh, 5 MiB mỗi ảnh</small>
        <input id={inputId} className="visually-hidden" type="file" multiple accept={imageTypes} disabled={disabled}
          aria-label="Chọn ảnh đính kèm" onChange={(event) => {
            if (event.currentTarget.files?.length) addFiles(Array.from(event.currentTarget.files));
            event.currentTarget.value = '';
          }} />
      </label>
      {error && <p className="field-error" role="alert">{error}</p>}
      {files.length > 0 && (
        <ul className="file-list" aria-label="Ảnh đính kèm">
          {files.map((file, index) => (
            <li key={`${file.name}:${file.size}:${file.lastModified}`}>
              <FileImage size={18} aria-hidden="true" />
              <span>{file.name}</span>
              <button className="icon-button" type="button" aria-label={`Bỏ ảnh ${file.name}`} disabled={disabled}
                onClick={() => {
                  setError('');
                  onChange(files.filter((_, position) => position !== index));
                }}><X size={17} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
