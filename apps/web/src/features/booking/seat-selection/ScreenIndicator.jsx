export function ScreenIndicator({ roomName }) {
  return (
    <div className="mb-6 flex w-full flex-col items-center">
      <div
        aria-hidden="true"
        className="h-1.5 w-4/5 max-w-lg rounded-t-full bg-gradient-to-r from-transparent via-slate-300/80 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none h-5 w-4/5 max-w-lg bg-gradient-to-b from-white/[0.06] to-transparent"
      />
      <p className="-mt-2 text-xs font-medium tracking-wide text-slate-400">
        Màn hình{roomName ? ` • ${roomName}` : ''}
      </p>
    </div>
  );
}
