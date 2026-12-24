import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

const TEXTAREA_CLASS = 'block min-h-24 w-full rounded-lg border border-white/12 bg-[#0B0D14] px-3 py-2 text-sm text-[#EEF0F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50';

/** Shows the image behind a URL field, or nothing while the URL does not load. */
function ImagePreview({ control, name, className }) {
  const src = useWatch({ control, name });
  const [failedSrc, setFailedSrc] = useState(null);
  if (!src || src === failedSrc) return null;
  return <img src={src} alt="Xem trước ảnh" onError={() => setFailedSrc(src)} className={`rounded-lg border border-white/12 object-cover ${className}`} />;
}

function GenreField({ field, genres, register }) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-sm font-medium">{field.label}</legend>
      <div className="flex flex-wrap gap-2 pt-1.5">
        {genres.map((genre) => (
          <label key={genre.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/12 px-3 py-2 text-sm hover:bg-white/[0.05] has-checked:border-rose-500 has-checked:bg-rose-500/10">
            <input type="checkbox" value={genre.id} {...register(field.key)} className="size-4 accent-rose-600" />
            {genre.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function CatalogForm({ config, record, cinemas, genres = [], onSave, onClose }) {
  const dialog = useRef(null);
  const [error, setError] = useState('');
  const editing = Boolean(record?.id);
  const { register, control, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(config.formSchema?.(record) ?? (editing ? config.updateSchema : config.createSchema)),
    defaultValues: record ? (config.toForm?.(record, genres) ?? record) : { ...config.defaults, cinemaId: cinemas[0]?.id ?? '' },
  });
  useEffect(() => {
    dialog.current.showModal();
  }, []);

  async function submit(values) {
    setError('');
    try { await onSave(values); } catch (failure) { setError(failure.status === 409 ? failure.message : 'Chưa thể lưu dữ liệu. Vui lòng thử lại.'); }
  }

  return (
    <dialog ref={dialog} aria-labelledby="catalog-form-title" onCancel={(event) => { event.preventDefault(); if (!isSubmitting) onClose(); }}
      className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto rounded-xl border border-white/[0.08] bg-[#11141C] p-5 text-[#EEF0F5] shadow-xl backdrop:bg-black/70 sm:p-6">
      <form noValidate onSubmit={handleSubmit(submit)} className="space-y-4">
        <h2 id="catalog-form-title" className="text-xl font-bold">{editing ? 'Sửa' : 'Thêm'} {config.singular}</h2>
        <fieldset disabled={isSubmitting} className="space-y-4">
          {config.fields.filter((field) => !editing || !field.createOnly).map((field) => {
            if (field.genres) return <GenreField key={field.key} field={field} genres={genres} register={register} />;
            const options = field.cinema ? Object.fromEntries(cinemas.map((cinema) => [cinema.id, cinema.name])) : field.options;
            const props = {
              // Prefixed so the ids never clash with the filters of the catalog page behind the dialog.
              id: `catalog-field-${field.key}`, ...register(field.key, field.boolean ? { setValueAs: (value) => value === true || value === 'true' } : {}),
              'aria-invalid': Boolean(errors[field.key]), 'aria-describedby': errors[field.key] ? `catalog-field-${field.key}-error` : undefined,
            };
            return (
              <div key={field.key} className="space-y-1.5">
                <label htmlFor={props.id} className="block text-sm font-medium">{field.label}</label>
                {options ? <Select {...props}>{Object.entries(options).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select>
                  : field.multiline ? <textarea {...props} rows={3} maxLength={field.maxLength} className={TEXTAREA_CLASS} />
                  : <Input {...props} type={field.type ?? 'text'} min={field.min} max={field.max} maxLength={field.maxLength} required={!field.optional} />}
                {field.preview && <ImagePreview control={control} name={field.key} className={field.preview} />}
                {errors[field.key] && <p id={`catalog-field-${field.key}-error`} className="text-sm text-rose-300">{errors[field.key].type === 'custom' ? errors[field.key].message : `Giá trị không hợp lệ. Vui lòng kiểm tra ${field.label.toLocaleLowerCase('vi')}.`}</p>}
              </div>
            );
          })}
        </fieldset>
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-white/[0.08] pt-4">
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>Hủy</Button>
          <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Đang lưu…' : 'Lưu'}</Button>
        </div>
      </form>
    </dialog>
  );
}
