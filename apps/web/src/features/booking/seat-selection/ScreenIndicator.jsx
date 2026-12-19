export function ScreenIndicator({ roomName }) {
  return (
    <div className="relative mb-6 flex flex-col items-center">
      <div
        aria-hidden="true"
        className="h-2.5 w-4/5 max-w-lg rounded-t-full bg-gradient-to-r from-slate-300 via-indigo-500 to-slate-300 shadow-[0_6px_18px_rgba(79,70,229,0.28)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none h-5 w-4/5 max-w-lg bg-gradient-to-b from-indigo-500/15 to-transparent"
      />
      <p className="-mt-2 text-xs font-bold uppercase tracking-[0.25em] text-slate-600">
        Màn hình{roomName ? ` • ${roomName}` : ''}
      </p>
    </div>
  );
}
