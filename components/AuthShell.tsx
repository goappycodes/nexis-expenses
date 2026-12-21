import { Logo } from "@/components/Logo";

export function AuthShell({ kicker, title, intro, children }: { kicker: string; title: React.ReactNode; intro: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-ink px-5 py-10 text-white sm:px-8 sm:py-16">
      <div className="mx-auto grid min-h-[calc(100vh-5rem)] max-w-6xl items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="max-w-xl">
          <Logo variant="white" className="h-7" />
          <p className="mt-16 text-xs font-bold uppercase tracking-[0.2em] text-crimson">Expenses desk</p>
          <h1 className="display mt-4 text-5xl sm:text-7xl">
            Spend it. <span className="serif-em text-crimson">Log it.</span> Get it back.
          </h1>
          <p className="mt-6 max-w-lg text-base leading-7 text-white/60 sm:text-lg">
            Petty expenses for every NEXIS team: log the bill, get it approved, and see exactly when you or the vendor are paid.
          </p>
          <ol className="mt-10 grid max-w-md grid-cols-3 gap-3 text-xs text-white/50">
            {["Submit", "Approve", "Reimburse"].map((s, i) => (
              <li key={s} className="border-t border-white/15 pt-3">
                <span className="serif-em text-crimson">0{i + 1}</span>
                <span className="mt-1 block text-white/80">{s}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#141519] p-6 shadow-2xl shadow-black/40 sm:p-9">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/45">{kicker}</p>
          <h2 className="display mt-3 text-3xl">{title}</h2>
          <p className="mt-2 text-sm leading-6 text-white/55">{intro}</p>
          {children}
        </section>
      </div>
    </main>
  );
}

export const darkInput =
  "mt-2 w-full rounded-xl border border-white/12 bg-white/[0.04] px-4 py-3 text-[15px] text-white outline-none transition placeholder:text-white/30 focus:border-crimson focus:bg-white/[0.07]";
