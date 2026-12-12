import { cn } from '@/lib/utils';

export function Table({ className, ...props }) {
  return <div className="overflow-x-auto"><table className={cn('w-full text-left text-sm', className)} {...props} /></div>;
}
export function TableHeader(props) { return <thead className="border-b border-slate-200 bg-slate-50" {...props} />; }
export function TableBody(props) { return <tbody className="divide-y divide-slate-200" {...props} />; }
export function TableRow(props) { return <tr className="hover:bg-slate-50/70" {...props} />; }
export function TableHead(props) { return <th scope="col" className="whitespace-nowrap px-4 py-3 font-semibold text-slate-700" {...props} />; }
export function TableCell(props) { return <td className="px-4 py-3 align-middle text-slate-700" {...props} />; }
