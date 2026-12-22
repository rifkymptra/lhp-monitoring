export default function AppLoading() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="space-y-2">
        <div className="h-3 w-28 rounded-full bg-slate-200" />
        <div className="h-7 w-56 rounded-xl bg-slate-200" />
        <div className="h-4 w-72 max-w-full rounded-lg bg-slate-100" />
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="h-20 rounded-2xl bg-white border border-slate-200" />
        <div className="h-20 rounded-2xl bg-white border border-slate-200" />
        <div className="h-20 rounded-2xl bg-white border border-slate-200" />
      </div>

      <div className="h-44 rounded-2xl bg-white border border-slate-200" />
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="h-28 rounded-2xl bg-white border border-slate-200" />
        <div className="h-28 rounded-2xl bg-white border border-slate-200" />
      </div>
    </div>
  );
}
