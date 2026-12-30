import { BrandMark } from "@/components/brand-mark";

export function AuthScreen({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.08fr_0.92fr]">
      <section className="relative flex min-h-[34rem] flex-col overflow-hidden bg-[radial-gradient(circle_at_top_left,rgba(196,161,90,0.32),transparent_34%),radial-gradient(circle_at_bottom_right,rgba(60,181,122,0.28),transparent_36%),linear-gradient(160deg,#0f4a38_0%,#0c3a2d_42%,#051c16_100%)] px-8 py-8 text-white lg:min-h-screen lg:px-12 lg:py-10">
        <div className="flex items-center gap-3">
          <BrandMark size={56} priority />
          <p className="text-xs font-semibold tracking-[0.22em] text-white/70">
            MNFSR WHEAT · MNFS&R
          </p>
        </div>
        <div className="mt-8">
          <h1 className="max-w-lg text-4xl font-semibold leading-tight lg:text-5xl">
            Wheat discharge and warehouse portal
          </h1>
          <p className="mt-4 max-w-md text-sm leading-6 text-white/75">
            Secure access for MNFSR super admins, warehouse admins, and province
            users. Local and imported wheat stay separate in every warehouse record.
          </p>
        </div>
        <div className="flex flex-1 items-center justify-center py-10">
          <BrandMark size={228} priority className="drop-shadow-[0_18px_40px_rgba(0,0,0,0.28)]" />
        </div>
        <p className="text-xs text-white/60">
          © 2026 Ministry of National Food Security & Research, Government of
          Pakistan
        </p>
      </section>

      <section className="relative flex min-h-screen flex-col bg-[radial-gradient(circle_at_top_right,rgba(47,154,104,0.18),transparent_32%),linear-gradient(180deg,#f4fbf6_0%,#d8f0e2_100%)] px-6 py-6 lg:py-8">
        <div className="fixed right-4 top-4 z-20 lg:absolute lg:right-8 lg:top-8">
          <BrandMark size={56} priority />
        </div>
        <div className="flex flex-1 items-center justify-center py-16 lg:py-8">
          <div className="card w-full max-w-md p-8">
            <p className="section-kicker">Secure sign in</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h2>
            <p className="mt-2 mb-6 text-sm leading-6 text-muted">{subtitle}</p>
            {children}
          </div>
        </div>
      </section>
    </div>
  );
}
