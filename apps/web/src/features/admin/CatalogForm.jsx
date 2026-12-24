import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

export function CatalogForm({ config, record, cinemas, onSave, onClose }) {
  const dialog = useRef(null);
  const [error, setError] = useState('');
  const editing = Boolean(record?.id);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(editing ? config.updateSchema : config.createSchema),
    defaultValues: record ?? { ...config.defaults, cinemaId: cinemas[0]?.id ?? '' },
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
                  : <Input {...props} type={field.type ?? 'text'} min={field.min} max={field.max} maxLength={field.maxLength} required={!field.optional} />}
                {errors[field.key] && <p id={`catalog-field-${field.key}-error`} className="text-sm text-rose-300">Giá trị không hợp lệ. Vui lòng kiểm tra {field.label.toLocaleLowerCase('vi')}.</p>}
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
