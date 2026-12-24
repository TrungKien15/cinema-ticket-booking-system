import { cn } from '@/lib/utils';

export function Table({ className, ...props }) {
  return <div className="overflow-x-auto"><table className={cn('w-full text-left text-sm', className)} {...props} /></div>;
}
export function TableHeader(props) { return <thead className="border-b border-white/[0.08] bg-white/[0.03]" {...props} />; }
export function TableBody(props) { return <tbody className="divide-y divide-white/[0.06]" {...props} />; }
export function TableRow(props) { return <tr className="hover:bg-white/[0.03]" {...props} />; }
export function TableHead(props) { return <th scope="col" className="whitespace-nowrap px-4 py-3 font-semibold text-slate-300" {...props} />; }
export function TableCell(props) { return <td className="px-4 py-3 align-middle text-slate-200" {...props} />; }
