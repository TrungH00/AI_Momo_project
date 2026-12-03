import { useId, useState } from 'react';
import { FileImage, UploadCloud, X } from 'lucide-react';
import { imageTypes, validateFiles } from './customerApi';
import { useLanguage } from './i18n';
import type { Message } from './messages';

export function UploadImages({ files, onChange, disabled = false }: {
  files: File[]; onChange: (files: File[]) => void; disabled?: boolean;
}) {
  const { t } = useLanguage();
  const inputId = useId();
  const [error, setError] = useState<Message>();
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
        <span><strong>{t('chooseImages')}</strong> {t('dropImages')}</span>
        <small>{t('uploadHint')}</small>
        <input id={inputId} className="visually-hidden" type="file" multiple accept={imageTypes} disabled={disabled}
          aria-label={t('chooseAttachments')} onChange={(event) => {
            if (event.currentTarget.files?.length) addFiles(Array.from(event.currentTarget.files));
            event.currentTarget.value = '';
          }} />
      </label>
      {error && <p className="field-error" role="alert">{t(error)}</p>}
      {files.length > 0 && (
        <ul className="file-list" aria-label={t('attachedImages')}>
          {files.map((file, index) => (
            <li key={`${file.name}:${file.size}:${file.lastModified}`}>
              <FileImage size={18} aria-hidden="true" />
              <span>{file.name}</span>
              <button className="icon-button" type="button" aria-label={t({ key: 'removeImage', values: { file: file.name } })} disabled={disabled}
                onClick={() => {
                  setError(undefined);
                  onChange(files.filter((_, position) => position !== index));
                }}><X size={17} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
